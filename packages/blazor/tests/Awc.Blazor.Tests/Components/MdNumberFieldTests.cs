using System.Diagnostics.CodeAnalysis;
using System.Linq.Expressions;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdNumberFieldTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdNumberField<double>>(p => p.Add(x => x.Value, 123.456));

        Assert.Null(typeof(MdNumberField<double>).GetCustomAttribute<ExperimentalAttribute>());
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-number-field[data-awc-catalog-pending]"));
        Assert.Equal("awc-number-field", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("123.456", field.Markup);
    }

    [Fact]
    public void InteractiveNonServerRendererIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        Assert.Contains("Interactive Server",
            Assert.Throws<InvalidOperationException>(() => Render<MdNumberField<int>>()).Message);
    }

    [Fact]
    public async Task AuthoritativeValuesKeepPrecisionAndIgnoreTypedBounds()
    {
        var peer = StartServer();
        var values = new List<double?>();
        var field = Render<MdNumberField<double?>>(p => p
            .Add(x => x.Value, 12.345)
            .Add(x => x.Max, 10)
            .Add(x => x.Locale, "de-DE")
            .Add(x => x.FormatOptions, """{"maximumFractionDigits":1}""")
            .Add(x => x.ValueChanged, values.Add));

        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        var initial = Assert.Single(Sent(peer).OfType<ValueMessage>());
        Assert.Equal(12.345, initial.Value.GetDouble());
        var properties = Assert.Single(Sent(peer).OfType<SnapshotMessage>()).Presentation.GetProperty("properties");
        Assert.False(properties.TryGetProperty("value", out _));
        Assert.Equal("de-DE", properties.GetProperty("locale").GetString());
        Assert.Equal("""{"maximumFractionDigits":1}""", properties.GetProperty("formatOptions").GetString());

        await field.Instance.ResetAsync(12.345);
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(initial.Revision + 1, reset.Revision);
        Assert.Equal(ValueDirective.Apply, reset.Directive);
        Assert.Equal(12.345, reset.Value.GetDouble());
        Assert.Empty(values);
        Assert.Equal(OutcomeKind.Superseded,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "10", 1))).Kind);

        var edit = Edit(peer, "null", 2) with { BaseRevision = reset.Revision };
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal([null], values);
    }

    [Fact]
    public async Task IntegerConversionRejectsFractionsAndLifecycleRepairClearsTheError()
    {
        var peer = StartServer();
        var model = new Model { Quantity = 2 };
        var form = new EditContext(model);
        Expression<Func<int?>> expression = () => model.Quantity;
        var fieldId = FieldIdentifier.Create(expression);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdNumberField<int?>>(0);
            builder.AddComponentParameter(1, nameof(MdNumberField<int?>.Value), model.Quantity);
            builder.AddComponentParameter(2, nameof(MdNumberField<int?>.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdNumberField<int?>.ValueChanged),
                EventCallback.Factory.Create<int?>(this, value => { model.Quantity = value; }));
            builder.CloseComponent();
        }));
        host.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "2.5", 1))).Kind);
        Assert.Equal("The Quantity field is not a valid number.", Assert.Single(form.GetValidationMessages(fieldId)));
        Assert.Equal(2, model.Quantity);

        var reply = await Receive(peer, new NonEditMessage(NonEditSource.FormReset, Json("null")));
        var repair = Assert.IsType<ValueMessage>(reply);
        Assert.Equal(0, repair.Revision);
        Assert.Equal(ValueDirective.Apply, repair.Directive);
        Assert.Equal(2, repair.Value.GetInt32());
        Assert.Empty(form.GetValidationMessages(fieldId));

        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "3", 2))).Kind);
        Assert.Equal(3, model.Quantity);
    }

    [Fact]
    public async Task NonNullableIntegerRejectsClearAndReleasesSubmitForAnAcceptedCommit()
    {
        var peer = StartServer();
        var values = new List<int>();
        var field = Render<MdNumberField<int>>(p => p.Add(x => x.ValueChanged, values.Add));
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "null", 1))).Kind);
        Assert.Empty(values);
        await Receive(peer, new SubmitRequestedMessage("first", After: new(0, 0, 1)));
        Assert.DoesNotContain(Sent(peer).OfType<SubmitDecisionMessage>(), x => x.Decision == SubmitDecision.Release);
        await Receive(peer, new SubmitAbandonedMessage("first"));

        var released = new TaskCompletionSource<SubmitDecisionMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        // Submit releases use interop and do not trigger a render.
        peer.Fail = identifier =>
        {
            if (identifier == "receive" && peer.Calls[^1].Args[2] is JsonElement payload &&
                Parse(payload.GetRawText()) is SubmitDecisionMessage { Decision: SubmitDecision.Release } decision)
            {
                released.TrySetResult(decision);
            }

            return null;
        };
        await Receive(peer, new SubmitRequestedMessage("second", After: new(0, 0, 2)));
        Assert.False(released.Task.IsCompleted);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "7", 2))).Kind);
        var release = await released.Task.WaitAsync(TimeSpan.FromSeconds(10), Xunit.TestContext.Current.CancellationToken);
        Assert.Equal("second", release.FormKey);
        Assert.Equal([7], values);
    }

    [Theory]
    [InlineData("setFocus")]
    [InlineData("select")]
    public async Task MethodsUseTheCoreTransport(string method)
    {
        var peer = StartServer();
        var field = Render<MdNumberField<double>>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var invoke = method == "setFocus" ? field.Instance.FocusAsync(cancellation) : field.Instance.SelectAsync(cancellation);
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));

        var call = Assert.Single(Sent(peer).OfType<MethodCallMessage>());
        Assert.Equal(method, call.Name);
        Assert.Equal(0, call.Args.GetArrayLength());
        await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null")));
        await invoke.WaitAsync(TimeSpan.FromSeconds(10), cancellation);
    }

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static EditMessage Edit(RecordingModule peer, string value, long sequence) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, 0, sequence, Json(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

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
        public int? Quantity { get; set; }
    }
}
