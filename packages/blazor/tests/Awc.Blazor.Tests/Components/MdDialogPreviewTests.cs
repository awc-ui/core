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

public sealed class MdDialogPreviewTests : BunitContext
{
    [Fact]
    public async Task ResetsInvalidateStaleRequestsAndAcceptOneCloseReasonPerRevision()
    {
        var peer = StartServer();
        var delivery = new List<string>();
        var dialog = Render<MdDialog>(p => p.Add(x => x.Open, true)
            .Add(x => x.OpenChanged, open => delivery.Add($"open:{open}"))
            .Add(x => x.OnCloseRequested, reason => delivery.Add($"reason:{reason}"))
            .Add(x => x.OnClosed, () => delivery.Add("closed")));
        dialog.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        Assert.Null(dialog.Instance.CreatePrerenderRequest());
        Assert.Empty(dialog.FindAll("awc-dialog"));

        var endpoint = Endpoint(peer);
        var baseline = Revision(peer);
        await dialog.Instance.ResetAsync(true);
        var reset = Revision(peer);
        Assert.Equal(baseline + 1, reset);
        Assert.Empty(delivery);
        await Send(dialog, endpoint, "overlayCloseRequest", baseline, "escape");
        await Send(dialog, endpoint, "overlayCloseRequest", reset, "invented");
        Assert.Empty(delivery);

        await Send(dialog, endpoint, "overlayCloseRequest", reset, "confirm");
        await Send(dialog, endpoint, "overlayCloseRequest", reset, "confirm");
        Assert.Equal(["open:False", "reason:Confirm"], delivery);
        Assert.False(dialog.Instance.Open);

        var closing = Revision(peer);
        await Send(dialog, endpoint, "overlayClosed", reset);
        await Send(dialog, endpoint, "overlayClosed", closing);
        await Send(dialog, endpoint, "overlayClosed", closing);
        Assert.Equal(["open:False", "reason:Confirm", "closed"], delivery);
    }

    [Fact]
    public async Task DialogsHaveSeparateOpenCommandsAndSynchronousGuardState()
    {
        var peer = StartServer();
        var firstChanges = new List<bool>();
        var secondChanges = new List<bool>();
        var first = Render<MdDialog>(p => p.Add(x => x.Open, true)
            .Add(x => x.BlockUserClose, true).Add(x => x.OpenChanged, firstChanges.Add));
        first.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var second = Render<MdDialog>(p => p.Add(x => x.Open, true).Add(x => x.OpenChanged, secondChanges.Add));
        second.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        var last = Revision(peer);
        await Send(first, Endpoint(peer, 0), "overlayCloseRequest", last, "escape");
        await Send(second, Endpoint(peer, 1), "overlayCloseRequest", last, "scrim");
        Assert.True(first.Instance.Open);
        Assert.False(second.Instance.Open);
        Assert.Empty(firstChanges);
        Assert.Equal([false], secondChanges);
    }

    [Fact]
    public async Task SheetsIsolateOpenStateAndOnlyBottomAcceptsTheDragReason()
    {
        var peer = StartServer();
        var sideReasons = new List<MdSheetCloseReason>();
        var bottomReasons = new List<MdSheetCloseReason>();
        var side = Render<MdSideSheet>(p => p.Add(x => x.Open, true)
            .Add(x => x.OnCloseRequested, sideReasons.Add));
        side.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var bottom = Render<MdBottomSheet>(p => p.Add(x => x.Open, true)
            .Add(x => x.OnCloseRequested, bottomReasons.Add));
        bottom.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        var revision = Revision(peer);

        await Send(side, Endpoint(peer, 0), "overlayCloseRequest", revision, "drag");
        await Send(bottom, Endpoint(peer, 1), "overlayCloseRequest", revision, "drag");

        Assert.True(side.Instance.Open);
        Assert.False(bottom.Instance.Open);
        Assert.Empty(sideReasons);
        Assert.Equal([MdSheetCloseReason.Drag], bottomReasons);
    }

    [Fact]
    public void EmptySplatClearsPreviouslyCapturedAttributes()
    {
        StartServer();
        var dialog = Render<MdDialog>(p => p.Add(x => x.Open, true)
            .Add(x => x.Headline, "Keep this headline").AddUnmatched("inert", ""));

        Assert.Equal("", dialog.Instance.AdditionalAttributes!["inert"]);
        dialog.Render(p => p.Add(x => x.Open, true));

        Assert.Null(dialog.Instance.AdditionalAttributes);
        Assert.True(dialog.Instance.Open);
        Assert.Equal("Keep this headline", dialog.Instance.Headline);
    }

    [Fact]
    public async Task PartialParametersRetainAnExplicitAttributeDictionary()
    {
        StartServer();
        IReadOnlyDictionary<string, object> attributes = new Dictionary<string, object> { ["inert"] = "" };
        var dialog = Render<MdDialog>(p => p.Add(x => x.AdditionalAttributes, attributes));

        await dialog.InvokeAsync(() => dialog.Instance.SetParametersAsync(ParameterView.Empty));
        await dialog.InvokeAsync(() => dialog.Instance.SetParametersAsync(ParameterView.FromDictionary(
            new Dictionary<string, object?> { [nameof(MdDialog.Open)] = true })));

        Assert.Same(attributes, dialog.Instance.AdditionalAttributes);
        Assert.Equal("", attributes["inert"]);
        Assert.True(dialog.Instance.Open);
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

    private static JsControlChannel Endpoint(RecordingModule peer, int index = 0) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Where(call => call.Identifier == "connect").ElementAt(index).Args[2]).Value;

    private static Task Send<T>(IRenderedComponent<T> dialog, JsControlChannel endpoint, string name, long revision,
        string? reason = null) where T : IComponent =>
        dialog.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(
            new CommandMessage(name, JsonSerializer.SerializeToElement(new { revision, reason })))));

    private static long Revision(RecordingModule peer) =>
        Assert.Single(Snapshots(peer).Last().Children!).Data.GetProperty("revision").GetInt64();

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return Assert.IsType<SnapshotMessage>(message);
        }).ToArray();
}
