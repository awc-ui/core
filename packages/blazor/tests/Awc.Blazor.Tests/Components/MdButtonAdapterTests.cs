using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Generated;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;

public sealed class MdButtonAdapterTests : BunitContext
{
    [Fact]
    public void TypedButtonCallbacksMatchReact()
    {
        var react = NamingCheck.LoadReact(Path.Combine(NamingCheck.RepositoryRoot(), "packages", "react", "src", "components"));
        Assert.Empty(NamingCheck.Problems([typeof(MdButton)], react, NamingCheck.LoadHelpers()));
    }

    [Fact]
    public async Task FiftyCommandsStartInOrderWithoutWaitingForSlowCallbacksOrRecheckingLaterPolicy()
    {
        var peer = StartServer();
        var commands = new List<MdButtonClickEventArgs>();
        var work = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var convenienceCalls = 0;
        var button = Render<MdButton>(p => p.Add(x => x.Text, "Save")
            .Add(x => x.OnMdClick, (MdButtonClickEventArgs args) =>
            {
                commands.Add(args);
                return work.Task;
            })
            .Add(x => x.OnClick, () => { convenienceCalls++; }));
        button.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var connect = Assert.Single(peer.Calls, call => call.Identifier == "connect");
        Assert.Equal(connect.Args[0], button.Find("awc-shell").GetAttribute("data-awc-id"));
        Assert.Equal(connect.Args[5], button.Find("awc-shell").GetAttribute("data-awc-attach"));

        for (var index = 0; index < 50; index++)
        {
            if (index == 25)
            {
                button.Render(p => p.Add(x => x.CancelClick, true).Add(x => x.Disabled, true).Add(x => x.Loading, true));
            }

            var received = await button.InvokeAsync(() => Endpoint(peer).ReceiveAsync(ProtocolCodec.Serialize(
                new CommandMessage("mdClick", Click(index.ToString())))));
            Assert.Null(received);
        }

        Assert.False(work.Task.IsCompleted);
        Assert.Equal(Enumerable.Range(0, 50).Select(i => i.ToString()), commands.Select(command => command.Value));
        Assert.Equal(50, convenienceCalls);
        var detail = commands[0];
        Assert.Equal("/reports", detail.Href);
        Assert.Equal("_self", detail.Target);
        Assert.True(detail.Toggle);
        Assert.True(detail.Selected);
        work.SetResult();
    }

    [Fact]
    public void ProjectsLinkAndCancellationPolicyAndKeepsNativeClickSeparate()
    {
        var peer = StartServer();
        var nativeCalls = 0;
        var commandCalls = 0;
        var button = Render<MdButton>(p => p
            .Add(x => x.Text, "Open report")
            .Add(x => x.Href, "reports?year=2026")
            .Add(x => x.Target, "_blank")
            .Add(x => x.Type, MdButtonType.Submit)
            .Add(x => x.DisableEnhancedNavigation, true)
            .Add(x => x.CancelClick, true)
            .Add(x => x.OnClick, () => { commandCalls++; })
            .Add(x => x.AdditionalAttributes, new Dictionary<string, object>
            {
                ["onclick"] = EventCallback.Factory.Create<MouseEventArgs>(this, () => { nativeCalls++; }),
                ["aria-label"] = "Open link in new tab",
            }));
        button.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var snapshot = Assert.Single(Snapshots(peer)).Presentation;
        Assert.Equal("Open report", snapshot.GetProperty("slots").GetProperty("").GetString());
        Assert.Equal("Open link in new tab", snapshot.GetProperty("attributes").GetProperty("aria-label").GetString());
        Assert.False(snapshot.GetProperty("attributes").TryGetProperty("onclick", out _));
        Assert.True(snapshot.GetProperty("button").GetProperty("cancelClick").GetBoolean());
        Assert.True(snapshot.GetProperty("button").GetProperty("disableEnhancedNavigation").GetBoolean());
        var properties = snapshot.GetProperty("properties");
        Assert.Equal("reports?year=2026", properties.GetProperty("href").GetString());
        Assert.Equal("_blank", properties.GetProperty("target").GetString());
        Assert.Equal("submit", properties.GetProperty("type").GetString());
        button.Find("awc-shell").Click();
        Assert.Equal(1, nativeCalls);
        Assert.Equal(0, commandCalls);
    }

    [Fact]
    public void LowercaseRazorOnclickBindsToTheShellWithoutBecomingACommandCallback()
    {
        var peer = StartServer();
        var calls = 0;
        var button = Render<MdButton>(p => p
            .AddUnmatched("onclick", EventCallback.Factory.Create<MouseEventArgs>(this, () => { calls++; })));
        button.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        button.Find("awc-shell").Click();
        Assert.Equal(1, calls);
        Assert.False(button.Instance.OnClick.HasDelegate);
    }

    [Fact]
    public async Task ARejectedShellRetriesUnderANewIdentityAndPublishesTheLatestParameters()
    {
        var peer = StartServer();
        var initial = new TaskCompletionSource<string?>(TaskCreationOptions.RunContinuationsAsynchronously);
        var attempts = 0;
        peer.AwaitProductConnect = (_, _) => ++attempts == 1 ? new(initial.Task) : ValueTask.FromResult<string?>("connected");
        var button = Render<MdButton>(p => p.Add(x => x.Text, "Original"));
        Assert.Single(peer.Calls, call => call.Identifier == "connect");
        button.Render(p => p.Add(x => x.Text, "Current"));
        Assert.Empty(Snapshots(peer));
        initial.SetResult("duplicate");

        button.WaitForAssertion(() =>
        {
            var connects = peer.Calls.Where(call => call.Identifier == "connect").ToArray();
            Assert.Equal(2, connects.Length);
            Assert.NotEqual(connects[0].Args[0], connects[1].Args[0]);
            Assert.Equal(connects[1].Args[0], button.Find("awc-shell").GetAttribute("data-awc-id"));
            Assert.Equal("Current", Assert.Single(Snapshots(peer)).Presentation.GetProperty("slots").GetProperty("").GetString());
        });
        await DisposeComponentsAsync();
        Assert.Single(peer.Calls, call => call.Identifier == "disconnect");
    }

    [Fact]
    public async Task InvalidAndLateCommandsAreIgnoredAndToggleNotificationsRetainTheirTypedDetail()
    {
        var peer = StartServer();
        var clicks = 0;
        var changes = new List<MdButtonChangeEventArgs>();
        var button = Render<MdButton>(p => p.Add(x => x.OnClick, () => { clicks++; })
            .Add(x => x.OnMdChange, changes.Add));
        button.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var endpoint = Endpoint(peer);
        foreach (var invalid in new[]
        {
            new CommandMessage("mdClick", JsonSerializer.SerializeToElement(new { detail = new { value = 3 } })),
            new CommandMessage("mdClick", Click("child"), "foreign"),
            new CommandMessage("other", Click("wrong")),
        })
        {
            Assert.Null(await button.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(invalid))));
        }

        var change = new NotificationMessage("mdChange", JsonSerializer.SerializeToElement(new
        {
            detail = new { value = "option", selected = true },
        }));
        Assert.Null(await button.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(change))));
        var delivered = Assert.Single(changes);
        Assert.Equal("option", delivered.Value);
        Assert.True(delivered.Selected);

        await DisposeComponentsAsync();
        Assert.Single(peer.Calls, call => call.Identifier == "disconnect");
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(new CommandMessage("mdClick", Click("late")))));
        Assert.Equal(0, clicks);
    }

    [Fact]
    public void StaticRequestProducesEncodedReadoutAndNoFocusOrActivationSurface()
    {
        Services.AddAwcBlazor();
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var button = Render<MdButton>(p => p.Add(x => x.Text, "Save <em>today</em> & close")
            .Add(x => x.Size, MdButtonSize.Lg)
            .Add(x => x.Density, -3)
            .Add(x => x.Variant, MdButtonVariant.Outlined)
            .Add(x => x.FullWidth, true)
            .Add(x => x.Icon, "save")
            .Add(x => x.Href, "/reports"));
        var host = button.Find("awc-button[data-awc-browser-pending][size=lg][density='-3'][variant=outlined][full-width]");
        Assert.False(host.HasAttribute("href"));
        Assert.False(host.HasAttribute("tabindex"));
        var readout = button.Find("[slot=awc-browser-placeholder][data-awc-browser-placeholder=awc-button][aria-busy=true]");
        Assert.Equal("Save <em>today</em> & close", readout.TextContent);
        Assert.Empty(button.FindAll("a,button,input,em"));
        Assert.Single(button.FindAll("[data-awc-placeholder-icon]"));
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

    private static JsonElement Click(string value) => JsonSerializer.SerializeToElement(new
    {
        detail = new { value, toggle = true, selected = true, href = "/reports", target = "_self" },
    });

    private static JsControlChannel Endpoint(RecordingModule peer) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls.Single(call => call.Identifier == "connect").Args[2]).Value;

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return Assert.IsType<SnapshotMessage>(message);
        }).ToArray();
}
