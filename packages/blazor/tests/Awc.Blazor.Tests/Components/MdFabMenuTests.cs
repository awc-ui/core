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

public sealed class MdFabMenuTests : BunitContext
{
    [Fact]
    public async Task KeyedRegistrationsRetainIdentityAndRejectAnEarlierRegistrationAfterRemoval()
    {
        var peer = ConfigureServer();
        var actions = new List<string>();
        RenderFragment Register(params string[] keys) => builder =>
        {
            foreach (var key in keys)
            {
                builder.OpenComponent<MdFabMenuItem>(0);
                builder.SetKey(key);
                builder.AddComponentParameter(1, nameof(MdFabMenuItem.Key), key);
                builder.AddComponentParameter(2, nameof(MdFabMenuItem.Label), key);
                builder.AddComponentParameter(3, nameof(MdFabMenuItem.OnMdClick),
                    EventCallback.Factory.Create(this, () => actions.Add(key)));
                builder.CloseComponent();
            }
        };

        var menu = Render<MdFabMenu>(p => p.Add(x => x.Anchor, "trigger").Add(x => x.ChildContent, Register("one", "two")));
        IReadOnlyList<ChildEntry> Children() => Sent(peer).OfType<SnapshotMessage>().Last().Children!;
        void ExpectOrder(params string[] order) =>
            menu.WaitForAssertion(() => Assert.Equal(order, Children().Select(child => child.Key)));

        ExpectOrder("one", "two");
        var old = Children()[1];
        Assert.Null(typeof(MdFabMenu).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdFabMenuItem).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Equal("awc-fab-menu", menu.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Empty(menu.FindAll("awc-fab-menu-item"));

        menu.Render(p => p.Add(x => x.ChildContent, Register("two", "one")));
        ExpectOrder("two", "one");
        Assert.Equal(old.Data.GetProperty("instance").GetString(), Children()[0].Data.GetProperty("instance").GetString());
        await Receive(peer, Action(old));
        Assert.Equal(["two"], actions);

        menu.Render(p => p.Add(x => x.ChildContent, Register("one")));
        ExpectOrder("one");
        menu.Render(p => p.Add(x => x.ChildContent, Register("one", "two")));
        ExpectOrder("one", "two");
        await Receive(peer, Action(old));
        Assert.Equal(["two"], actions);
        await Receive(peer, Action(Children()[1]));
        Assert.Equal(["two", "two"], actions);
    }

    [Fact]
    public async Task AppCommandsUseTheAttachedChannelAndCarryTheTriggerIdentity()
    {
        var peer = ConfigureServer();
        var menu = Render<MdFabMenu>(p => p.Add(x => x.Anchor, "trigger"));
        menu.WaitForAssertion(() => Assert.NotEmpty(Sent(peer).OfType<SnapshotMessage>()));

        var token = Xunit.TestContext.Current.CancellationToken;
        var opening = menu.Instance.ShowAsync(token);
        menu.WaitForAssertion(() => Assert.Single(Sent(peer).OfType<MethodCallMessage>()));
        var show = Sent(peer).OfType<MethodCallMessage>().Single();
        Assert.Equal("show", show.Name);
        Assert.Equal("trigger", show.Args[0].GetString());
        await Receive(peer, new MethodResultMessage(show.CorrelationId, MethodResultStatus.Ok,
            JsonSerializer.SerializeToElement(true)));
        Assert.True(await opening);

        var closing = menu.Instance.CloseAsync(token);
        menu.WaitForAssertion(() => Assert.Equal(2, Sent(peer).OfType<MethodCallMessage>().Count()));
        var close = Sent(peer).OfType<MethodCallMessage>().Last();
        Assert.Equal("close", close.Name);
        Assert.Equal("trigger", close.Args[0].GetString());
        await Receive(peer, new MethodResultMessage(close.CorrelationId, MethodResultStatus.Ok,
            JsonSerializer.SerializeToElement(false)));
        Assert.False(await closing);
    }

    private RecordingModule ConfigureServer()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return peer;
    }

    private static ToScriptMessage[] Sent(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .ToArray();

    private static Task<string?> Receive(RecordingModule peer, ToDotNetMessage message) =>
        Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value
            .ReceiveAsync(ProtocolCodec.Serialize(message));

    private static CommandMessage Action(ChildEntry child) => new("mdClick",
        JsonSerializer.SerializeToElement(new { instance = child.Data.GetProperty("instance").GetString() }), child.Key);
}
