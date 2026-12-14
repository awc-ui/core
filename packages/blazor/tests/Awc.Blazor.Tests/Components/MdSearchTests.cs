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

public sealed class MdSearchTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        var port = new CapturingPrerenderer(default(AwcPrerenderResult)!);
        Services.AddSingleton<IAwcPrerenderer>(port);
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdSearch>();

        Assert.Equal(typeof(MdInputBase<string>), field.Instance.GetType().BaseType);
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        Assert.Null(typeof(MdSearch).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-search", Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests)).Tag);
        Assert.NotNull(field.Find("awc-shell > awc-search[data-awc-catalog-pending]"));
        Assert.Equal("awc-search", field.Find("awc-shell").GetAttribute("data-awc-kind"));
    }

    [Fact]
    public void InitialSnapshotProjectsTypedPresentation()
    {
        var peer = StartServer();
        var field = Render<MdSearch>(p => p
            .Add(x => x.Value, "initial")
            .Add(x => x.Placeholder, "Find a city")
            .Add(x => x.InputAriaLabel, "City search")
            .Add(x => x.Debounce, 250)
            .Add(x => x.Loading, true)
            .Add(x => x.Disabled, true));

        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));
        Assert.Equal("awc-search", field.Find("awc-shell").GetAttribute("data-awc-kind"));
        var snapshot = Assert.IsType<SnapshotMessage>(Sent(peer)[0]);
        Assert.Null(snapshot.Children);
        var properties = snapshot.Presentation.GetProperty("properties");
        Assert.Equal("Find a city", properties.GetProperty("placeholder").GetString());
        Assert.Equal("City search", properties.GetProperty("inputAriaLabel").GetString());
        Assert.Equal(250, properties.GetProperty("debounce").GetInt32());
        Assert.True(properties.GetProperty("loading").GetBoolean());
        Assert.True(properties.GetProperty("disabled").GetBoolean());
        Assert.False(properties.TryGetProperty("value", out _));
        Assert.Equal("initial", Assert.IsType<ValueMessage>(Sent(peer)[1]).Value.GetString());
    }

    [Fact]
    public async Task ImmediateBindingKeepsRawInputAndObservesSearchSubmitAndBlurSeparately()
    {
        var peer = StartServer();
        var calls = new List<(string Event, string Value)>();
        var field = Render<MdSearch>(p => p
            .Add(x => x.ValueChanged, value => calls.Add(("input", value)))
            .Add(x => x.OnMdSearch, (MdSearchSearchEventArgs args) => calls.Add(("search", args.Value)))
            .Add(x => x.OnMdSubmit, (MdSearchSubmitEventArgs args) => calls.Add(("submit", args.Value)))
            .Add(x => x.OnMdChange, (MdSearchChangeEventArgs args) => calls.Add(("blur", args.Value))));
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        var edit = Edit(peer, "  York ", sequence: 1);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(await Receive(peer, edit)).Kind);
        Assert.Equal([("input", "  York ")], calls);

        await Receive(peer, new NotificationMessage("mdSearch", Json("""{"detail":{"value":"York"}}""")));
        var rawPayload = Json("""{"detail":{"value":"  York "}}""");
        await Receive(peer, new CommandMessage("mdSubmit", rawPayload));
        await Receive(peer, new CommandMessage("mdChange", rawPayload));
        await Receive(peer, new CommandMessage("mdSubmit", Json("""{"detail":{"value":true}}""")));
        await Receive(peer, new CommandMessage("mdChange", Json("""{"detail":"invalid"}""")));
        Assert.Equal([("input", "  York "), ("search", "York"), ("submit", "  York "), ("blur", "  York ")], calls);
        Assert.Equal("  York ", field.Instance.Value);
        Assert.Equal(OutcomeKind.Rejected, Assert.IsType<OutcomeMessage>(
            await Receive(peer, edit with { Sequence = 2, Value = Json("null") })).Kind);
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(
            await Receive(peer, Edit(peer, "", sequence: 3))).Kind);
        Assert.Equal(("input", ""), calls[^1]);
    }

    [Fact]
    public async Task SameValueResetAdvancesRevisionAndSupersedesOldEdits()
    {
        var peer = StartServer();
        var changes = new List<string>();
        var field = Render<MdSearch>(p => p
            .Add(x => x.Value, "initial")
            .Add(x => x.ValueChanged, changes.Add));
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        await field.Instance.ResetAsync("initial");

        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal((0L, 1L, ValueDirective.Apply, "initial"), (reset.Generation, reset.Revision, reset.Directive, reset.Value.GetString()));
        Assert.Empty(changes);
        Assert.Equal(OutcomeKind.Superseded, Assert.IsType<OutcomeMessage>(
            await Receive(peer, Edit(peer, "stale", sequence: 1))).Kind);

        await field.Instance.ResetAsync("");
        Assert.Equal([""], changes);
        Assert.Equal("", field.Instance.Value);
        var reconcile = Assert.IsType<ValueMessage>(await Receive(peer,
            new NonEditMessage(NonEditSource.FormReset, Json("\"initial\""))));
        Assert.Equal((2L, ""), (reconcile.Revision, reconcile.Value.GetString()));
    }

    [Fact]
    public async Task EditContextTracksImmediateInputAndSubmitWaitsForItsEdit()
    {
        var peer = StartServer();
        var model = new Model();
        var form = new EditContext(model);
        Expression<Func<string>> expression = () => model.Query;
        var fieldId = FieldIdentifier.Create(expression);
        var changes = new List<FieldIdentifier>();
        form.OnFieldChanged += (_, args) => changes.Add(args.FieldIdentifier);
        var host = Render<EditForm>(p => p.Add(x => x.EditContext, form).Add(x => x.ChildContent, _ => builder =>
        {
            builder.OpenComponent<MdSearch>(0);
            builder.AddComponentParameter(1, nameof(MdSearch.Value), model.Query);
            builder.AddComponentParameter(2, nameof(MdSearch.ValueExpression), expression);
            builder.AddComponentParameter(3, nameof(MdSearch.ValueChanged),
                EventCallback.Factory.Create<string>(this, value => { model.Query = value; }));
            builder.CloseComponent();
        }));
        var field = host.FindComponent<MdSearch>();
        field.WaitForAssertion(() => Assert.True(Sent(peer).Length >= 2));

        await Receive(peer, new SubmitRequestedMessage("1", After: new SubmitWatermark(0, 0, 1)));
        Assert.DoesNotContain(Sent(peer).OfType<SubmitDecisionMessage>(), x => x.Decision == SubmitDecision.Release);
        Assert.False(form.IsModified(fieldId));
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(
            await Receive(peer, Edit(peer, "York", sequence: 1))).Kind);
        Assert.Equal("York", model.Query);
        Assert.Equal(fieldId, Assert.Single(changes));
        Assert.True(form.IsModified(fieldId));
        field.WaitForAssertion(() => Assert.Contains("modified", Class(peer), StringComparison.Ordinal));
        var validation = new ValidationMessageStore(form);
        await field.InvokeAsync(() =>
        {
            validation.Add(fieldId, "Try another query.");
            form.NotifyValidationStateChanged();
        });
        field.WaitForAssertion(() => Assert.Contains("invalid", Class(peer), StringComparison.Ordinal));
        field.WaitForAssertion(() =>
            Assert.Contains(Sent(peer).OfType<SubmitDecisionMessage>(), x => x.Decision == SubmitDecision.Release));
    }

    [Fact]
    public async Task ManagedMethodsUseTheNativeNames()
    {
        var peer = StartServer();
        var field = Render<MdSearch>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var calls = new Dictionary<string, Task>
        {
            ["show"] = field.Instance.ShowAsync(cancellation),
            ["close"] = field.Instance.CloseAsync(cancellation),
            ["focusInput"] = field.Instance.FocusAsync(cancellation),
            ["toggle"] = field.Instance.ToggleAsync(cancellation),
            ["whenClosed"] = field.Instance.WhenClosedAsync(cancellation),
        };
        field.WaitForAssertion(() => Assert.Equal(calls.Count, Sent(peer).OfType<MethodCallMessage>().Count()));

        foreach (var call in Sent(peer).OfType<MethodCallMessage>().Reverse())
        {
            Assert.Contains(call.Name, calls.Keys);
            Assert.Equal(0, call.Args.GetArrayLength());
            await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null")));
        }

        await Task.WhenAll(calls.Values).WaitAsync(TimeSpan.FromSeconds(10), cancellation);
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

    private static EditMessage Edit(RecordingModule peer, string value, long sequence, long revision = 0) =>
        new(Assert.IsType<string>(peer.Calls[0].Args[0]), 0, revision, sequence, JsonSerializer.SerializeToElement(value));

    private static async Task<ToScriptMessage?> Receive(RecordingModule peer, ToDotNetMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var reply = await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        return reply is null ? null : Parse(reply);
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call => Parse(Assert.IsType<JsonElement>(call.Args[2]).GetRawText())).ToArray();

    private static string Class(RecordingModule peer) =>
        Sent(peer).OfType<SnapshotMessage>().Last().Presentation.GetProperty("class").GetString()!;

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
        public string Query { get; set; } = "";
    }
}
