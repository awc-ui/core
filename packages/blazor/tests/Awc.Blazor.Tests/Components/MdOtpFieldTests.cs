using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Prerendering;
using Awc.Blazor.Tests.Interop;
using Awc.Blazor.Tests.Prerendering;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdOtpFieldTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        var port = new CapturingPrerenderer(default(AwcPrerenderResult)!);
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdOtpField>(p => p.Add(x => x.Value, "543210"));

        Assert.Null(typeof(MdOtpField).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-otp-field", Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Tag);
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-otp-field[data-awc-catalog-pending]"));
        Assert.Equal("awc-otp-field", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-draft-key"));
        Assert.DoesNotContain("543210", field.Markup);
    }

    [Fact]
    public async Task PresentationExcludesTheValueAndMaskChangesDoNotApplyAValue()
    {
        var peer = StartServer();
        var field = Render<MdOtpField>(p => p
            .Add(x => x.Value, "543210")
            .Add(x => x.Length, 7)
            .Add(x => x.ValidationType, MdOtpFieldValidationType.Alphanumeric)
            .Add(x => x.Transform, MdOtpFieldTransform.Uppercase)
            .Add(x => x.Label, "Verification code")
            .Add(x => x.ReadOnly, true)
            .Add(x => x.AutoSubmit, true)
            .Add(x => x.Mask, false)
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
            {
                ["name"] = "code",
                ["VaLuE"] = "543210",
            }));

        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));
        var shell = field.Find("awc-shell");
        Assert.Equal("awc-otp-field", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-draft-claim"));
        Assert.False(shell.HasAttribute("data-awc-draft-key"));
        var initial = Assert.IsType<SnapshotMessage>(Sent(peer)[0]);
        Assert.DoesNotContain("543210", initial.Presentation.GetRawText());
        Assert.DoesNotContain("543210", field.Markup);
        var props = initial.Presentation.GetProperty("properties");
        Assert.Equal("code", props.GetProperty("name").GetString());
        Assert.Equal("Verification code", props.GetProperty("label").GetString());
        Assert.Equal("alphanumeric", props.GetProperty("validationType").GetString());
        Assert.Equal("uppercase", props.GetProperty("transform").GetString());
        Assert.Equal(7, props.GetProperty("length").GetInt32());
        Assert.True(props.GetProperty("readOnly").GetBoolean());
        Assert.True(props.GetProperty("autoSubmit").GetBoolean());
        Assert.Equal("543210", Assert.Single(Sent(peer).OfType<ValueMessage>()).Value.GetString());

        field.Render(p => p.Add(x => x.Mask, true));
        field.WaitForAssertion(() => Assert.True(Properties(peer).GetProperty("mask").GetBoolean()));
        Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "1", sequence: 1))).Kind);
    }

    [Fact]
    public async Task ImmediateBindingAndTypedNotificationsHaveIndependentDelivery()
    {
        var peer = StartServer(out var logs);
        var values = new List<string>();
        var changes = new List<string>();
        var completions = new List<string>();
        Render<MdOtpField>(p => p
            .Add(x => x.ValueChanged, values.Add)
            .Add(x => x.OnMdChange, (MdOtpFieldChangeEventArgs e) => changes.Add(e.Value))
            .Add(x => x.OnMdComplete, (MdOtpFieldCompleteEventArgs e) => completions.Add(e.Value)));

        await Receive(peer, new NotificationMessage("mdInput", Json("""{"detail":"1"}""")));
        Assert.Empty(values);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "1", sequence: 1))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "123456", sequence: 2))).Kind);
        Assert.Empty(changes);
        Assert.Empty(completions);

        await Receive(peer, new NotificationMessage("mdChange", Json("""{"detail":"123456"}""")));
        var complete = new NotificationMessage("mdComplete", Json("""{"detail":{"value":"123456"}}"""));
        await Receive(peer, complete);
        await Receive(peer, complete);
        await Receive(peer, new NotificationMessage("mdComplete", Json("""{"detail":"bad-secret"}""")));

        Assert.Equal(["1", "123456"], values);
        Assert.Equal(["123456"], changes);
        Assert.Equal(["123456", "123456"], completions);
        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "bad-secret", sequence: 3))).Kind);
        Assert.Contains(logs.Entries, x => x.Message.Contains("otp.value", StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Entries, x => x.Message.Contains("bad-secret", StringComparison.Ordinal) ||
            x.Message.Contains("123456", StringComparison.Ordinal));
    }

    [Fact]
    public async Task RequiredValidationAndAutoSubmitWaitForTheCompletedEdit()
    {
        var peer = StartServer();
        var model = new Model();
        var form = new EditContext(model);
        Expression<Func<string>> expression = () => model.Code;
        var fieldId = FieldIdentifier.Create(expression);
        var fieldChanges = new List<FieldIdentifier>();
        form.OnFieldChanged += (_, args) => fieldChanges.Add(args.FieldIdentifier);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdOtpField>(0);
            builder.AddComponentParameter(1, nameof(MdOtpField.Value), model.Code);
            builder.AddComponentParameter(2, nameof(MdOtpField.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdOtpField.ValueChanged),
                EventCallback.Factory.Create<string>(this, value => { model.Code = value; }));
            builder.AddComponentParameter(4, nameof(MdOtpField.Required), true);
            builder.AddComponentParameter(5, nameof(MdOtpField.AutoSubmit), true);
            builder.CloseComponent();
        }));
        var field = host.FindComponent<MdOtpField>();
        var properties = Properties(peer);
        Assert.True(properties.GetProperty("error").GetBoolean());
        Assert.Equal("Please enter the complete code.", properties.GetProperty("incompleteLabel").GetString());
        Assert.False(form.Validate());

        await Receive(peer, Edit(peer, "000", sequence: 1));
        Assert.Equal("000", model.Code);
        Assert.Equal(fieldId, Assert.Single(fieldChanges));
        Assert.False(form.Validate());

        var released = new TaskCompletionSource<SubmitDecisionMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        // The submit decision is an interop send and does not trigger a render.
        peer.Fail = identifier =>
        {
            if (identifier == "receive" && peer.Calls[^1].Args[2] is JsonElement payload &&
                Parse(payload.GetRawText()) is SubmitDecisionMessage { Decision: SubmitDecision.Release } decision)
            {
                released.TrySetResult(decision);
            }

            return null;
        };
        await Receive(peer, new SubmitRequestedMessage("1", After: new SubmitWatermark(0, 0, 2)));
        Assert.False(released.Task.IsCompleted);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "000123", sequence: 2))).Kind);
        var release = await released.Task.WaitAsync(TimeSpan.FromSeconds(10), Xunit.TestContext.Current.CancellationToken);
        Assert.Equal("1", release.FormKey);

        Assert.Equal("000123", model.Code);
        Assert.Equal([fieldId, fieldId], fieldChanges);
        Assert.True(form.Validate());
        field.WaitForAssertion(() => Assert.False(Properties(peer).GetProperty("error").GetBoolean()));

        var otherValidation = new ValidationMessageStore(form);
        otherValidation.Add(fieldId, "Rejected code 000123");
        await field.InvokeAsync(form.NotifyValidationStateChanged);
        field.WaitForAssertion(() => Assert.Equal("The one-time code is invalid.", Properties(peer).GetProperty("errorText").GetString()));
        Assert.DoesNotContain(Sent(peer).OfType<SnapshotMessage>(),
            snap => snap.Presentation.GetRawText().Contains("000123", StringComparison.Ordinal));
    }

    [Fact]
    public async Task ResetIsAuthoritativeAndNativeLifecycleEventsDoNotEditTheModel()
    {
        var peer = StartServer();
        var values = new List<string>();
        var field = Render<MdOtpField>(p => p
            .Add(x => x.Value, "543210")
            .Add(x => x.ValueChanged, values.Add));
        await field.Instance.ResetAsync("543210");

        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal((0L, 1L, ValueDirective.Apply, "543210"), (reset.Generation, reset.Revision, reset.Directive, reset.Value.GetString()));
        Assert.Empty(values);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "1", sequence: 1))).Kind);
        foreach (var source in new[] { NonEditSource.FormReset, NonEditSource.StateRestore })
        {
            var repair = Assert.IsType<ValueMessage>(await Receive(peer, new NonEditMessage(source, Json("\"\""))));
            Assert.Equal((1L, "543210"), (repair.Revision, repair.Value.GetString()));
        }

        Assert.Empty(values);
        var exception = await Assert.ThrowsAsync<ArgumentException>(() => field.Instance.ResetAsync("bad-secret"));
        Assert.DoesNotContain("bad-secret", exception.Message);
        Assert.Equal(2, Sent(peer).OfType<ValueMessage>().Count());

        await field.Instance.ResetAsync("");
        Assert.Equal([""], values);
        Assert.Equal(2, Sent(peer).OfType<ValueMessage>().Last().Revision);
    }

    [Fact]
    public async Task AuthoritativeValuesMustAlreadyMatchTheCoreFormat()
    {
        var peer = StartServer();
        var field = Render<MdOtpField>(p => p
            .Add(x => x.Length, 3)
            .Add(x => x.ValidationType, MdOtpFieldValidationType.None)
            .Add(x => x.Transform, MdOtpFieldTransform.Uppercase));
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        foreach (var invalid in new[] { "ab", "A B", "ABCD", "ß", "ı" })
        {
            await Assert.ThrowsAsync<ArgumentException>(() => field.Instance.ResetAsync(invalid));
        }

        Assert.Single(Sent(peer).OfType<ValueMessage>());
        await field.Instance.ResetAsync("ÉSS");
        Assert.Equal("ÉSS", Sent(peer).OfType<ValueMessage>().Last().Value.GetString());
    }

    [Fact]
    public void InteractiveWebAssemblyRejectsTheControlWithoutDisclosingItsCode()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        var error = Assert.Throws<InvalidOperationException>(() => Render<MdOtpField>(p => p.Add(x => x.Value, "543210")));

        Assert.Contains("Interactive Server", error.Message);
        Assert.DoesNotContain("543210", error.Message);
    }

    [Fact]
    public async Task FocusUsesCoreSetFocusWithoutArguments()
    {
        var peer = StartServer();
        var field = Render<MdOtpField>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var focus = field.Instance.FocusAsync(cancellation);
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));

        var call = Assert.Single(Sent(peer).OfType<MethodCallMessage>());
        Assert.Equal("setFocus", call.Name);
        Assert.Equal(0, call.Args.GetArrayLength());
        await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null")));
        await focus.WaitAsync(TimeSpan.FromSeconds(10), cancellation);
    }

    private RecordingModule StartServer() => StartServer(out _);

    private RecordingModule StartServer(out LogCapture logs)
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        logs = Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static EditMessage Edit(RecordingModule peer, string value, long sequence) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, 0, sequence, JsonSerializer.SerializeToElement(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static JsonElement Properties(RecordingModule peer) =>
        Sent(peer).OfType<SnapshotMessage>().Last().Presentation.GetProperty("properties");

    private static ToScriptMessage Parse(string text)
    {
        Assert.True(ProtocolCodec.TryParseToScript(text, out var message));
        return message;
    }

    private static JsonElement Json(string text)
    {
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }

    private sealed class Model
    {
        public string Code { get; set; } = "";
    }
}
