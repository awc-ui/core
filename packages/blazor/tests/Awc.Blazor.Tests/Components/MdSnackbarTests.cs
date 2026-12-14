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

public sealed class MdSnackbarTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var component = Render<MdSnackbar>(p => p.Add(x => x.Message, "Saved"));
        component.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, component.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = component.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-snackbar[data-awc-catalog-pending]"));
        Assert.Equal("awc-snackbar", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.Null(typeof(MdSnackbar).GetCustomAttribute<ExperimentalAttribute>());
    }

    [Fact]
    public async Task PublishesClosedPresentationAndDispatchesOnlyValidCommands()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        var log = new List<string>();
        var component = Render<MdSnackbar>(p => p.Add(x => x.Message, "Saved <draft>")
            .Add(x => x.AutoHide, false)
            .Add(x => x.AutoHideDuration, 1500)
            .Add(x => x.Politeness, MdSnackbarPoliteness.Assertive)
            .Add(x => x.OnMdOpen, () => log.Add("open"))
            .Add(x => x.OnMdAction, () => log.Add("action"))
            .Add(x => x.OnMdClose, args => log.Add(args.Reason))
            .Add(x => x.OnClosed, () => log.Add("closed")));
        component.WaitForAssertion(() => Assert.Single(Sent().OfType<SnapshotMessage>()));
        var props = Assert.Single(Sent().OfType<SnapshotMessage>()).Presentation.GetProperty("properties");
        Assert.Equal("Saved <draft>", props.GetProperty("message").GetString());
        Assert.False(props.GetProperty("autoHide").GetBoolean());
        Assert.Equal(1500, props.GetProperty("autoHideDuration").GetInt32());
        Assert.Equal("assertive", props.GetProperty("politeness").GetString());
        Assert.False(props.TryGetProperty("open", out _));

        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var show = component.Instance.ShowAsync(Xunit.TestContext.Current.CancellationToken);
        component.WaitForAssertion(() => Assert.Single(Sent().OfType<MethodCallMessage>()));
        var showCall = Assert.Single(Sent().OfType<MethodCallMessage>());
        Assert.Equal("show", showCall.Name);
        Assert.Equal(0, showCall.Args.GetArrayLength());
        await Receive(new MethodResultMessage(showCall.CorrelationId, MethodResultStatus.Ok,
            JsonSerializer.SerializeToElement(true)));
        Assert.True(await show);

        var hide = component.Instance.HideAsync(MdSnackbarCloseReason.Action, Xunit.TestContext.Current.CancellationToken);
        component.WaitForAssertion(() => Assert.Equal(2, Sent().OfType<MethodCallMessage>().Count()));
        var hideCall = Sent().OfType<MethodCallMessage>().Last();
        Assert.Equal("hide", hideCall.Name);
        Assert.Equal("action", hideCall.Args[0].GetString());
        await Receive(new MethodResultMessage(hideCall.CorrelationId, MethodResultStatus.Ok,
            JsonSerializer.SerializeToElement(true)));
        Assert.True(await hide);

        var empty = JsonSerializer.SerializeToElement(new { });
        var reason = JsonSerializer.SerializeToElement(new { reason = "auto" });
        await Receive(new CommandMessage("mdOpen", empty));
        await Receive(new CommandMessage("mdAction", empty));
        await Receive(new CommandMessage("mdClose", JsonSerializer.SerializeToElement(new { reason = "unexpected" })));
        await Receive(new CommandMessage("mdClose", reason, "child"));
        await Receive(new CommandMessage("mdClose", reason));
        await Receive(new CommandMessage("closed", empty));
        Assert.Equal(["open", "action", "auto", "closed"], log);

        Task<string?> Receive(ToDotNetMessage message) => endpoint.ReceiveAsync(ProtocolCodec.Serialize(message));
        ToScriptMessage[] Sent() => peer.Calls.Where(call => call.Identifier == "receive")
            .Select(call =>
            {
                Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
                return message;
            }).ToArray();
    }
}
