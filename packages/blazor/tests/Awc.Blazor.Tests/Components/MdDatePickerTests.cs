using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdDatePickerTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));

        var field = Render<MdDatePicker>(p => p.Add(x => x.Value, "2024-02-29"));

        Assert.Null(typeof(MdDatePicker).GetCustomAttribute<ExperimentalAttribute>());
        field.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, field.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = field.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-date-picker[data-awc-catalog-pending]"));
        Assert.Equal("awc-date-picker", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("2024-02-29", field.Markup);
    }

    [Fact]
    public void InteractiveNonServerRendererIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));

        Assert.Contains("Interactive Server",
            Assert.Throws<InvalidOperationException>(() => Render<MdDatePicker>()).Message);
    }

    [Fact]
    public async Task InvariantDateBindingRejectsNoncanonicalEditsAndRepairsReset()
    {
        var peer = StartServer();
        var values = new List<string>();
        var field = Render<MdDatePicker>(p => p
            .Add(x => x.Value, "2024-02-28")
            .Add(x => x.Locale, "de-DE")
            .Add(x => x.ValueChanged, values.Add));
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<ValueMessage>()));
        Assert.Equal("2024-02-28", Assert.Single(Sent(peer).OfType<ValueMessage>()).Value.GetString());

        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"29.02.2024\"", 1))).Kind);
        Assert.Equal(OutcomeKind.Rejected,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"2025-02-29\"", 2))).Kind);
        Assert.Equal(OutcomeKind.Accepted,
            Assert.IsType<OutcomeMessage>(await Receive(peer, Edit(peer, "\"2024-02-29\"", 3))).Kind);
        Assert.Equal(["2024-02-29"], values);

        var released = new TaskCompletionSource<SubmitDecisionMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        // Delivery through interop does not cause a render.
        peer.Fail = identifier =>
        {
            if (identifier == "receive" && peer.Calls[^1].Args[2] is JsonElement payload &&
                Parse(payload.GetRawText()) is SubmitDecisionMessage decision)
            {
                released.TrySetResult(decision);
            }

            return null;
        };
        await Receive(peer, new SubmitRequestedMessage("save", After: new(0, 0, 3)));
        var release = await released.Task.WaitAsync(TimeSpan.FromSeconds(5), Xunit.TestContext.Current.CancellationToken);
        Assert.Equal("save", release.FormKey);
        Assert.Equal(SubmitDecision.Release, release.Decision);

        var repair = Assert.IsType<ValueMessage>(await Receive(peer,
            new NonEditMessage(NonEditSource.FormReset, Json("\"\""))));
        Assert.Equal(ValueDirective.Apply, repair.Directive);
        Assert.Equal("2024-02-28", repair.Value.GetString());
        Assert.Single(values);

        await field.Instance.ResetAsync("2024-02-29");
        var reset = Sent(peer).OfType<ValueMessage>().Last();
        Assert.Equal(1, reset.Revision);
        Assert.Equal("2024-02-29", reset.Value.GetString());
        Assert.Single(values);
        var cleared = Edit(peer, "\"\"", 4) with { BaseRevision = reset.Revision };
        Assert.Equal(OutcomeKind.Accepted, Assert.IsType<OutcomeMessage>(await Receive(peer, cleared)).Kind);
        Assert.Equal(["2024-02-29", ""], values);
    }

    [Theory]
    [InlineData("focusInput")]
    [InlineData("show")]
    [InlineData("close")]
    public async Task ImperativeMethodUsesTheCoreTransport(string method)
    {
        var peer = StartServer();
        var field = Render<MdDatePicker>();
        var cancellation = Xunit.TestContext.Current.CancellationToken;
        var pending = method switch
        {
            "focusInput" => field.Instance.FocusAsync(cancellation),
            "show" => field.Instance.ShowAsync(cancellation),
            _ => field.Instance.CloseAsync(cancellation),
        };
        field.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));
        var call = Assert.Single(Sent(peer).OfType<MethodCallMessage>());
        Assert.Equal(method, call.Name);
        Assert.Equal(0, call.Args.GetArrayLength());
        await Receive(peer, new MethodResultMessage(call.CorrelationId, MethodResultStatus.Ok, Json("null")));
        await pending.WaitAsync(TimeSpan.FromSeconds(10), cancellation);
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

}
