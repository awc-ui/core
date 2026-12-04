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

public sealed class MdAvatarTests : BunitContext
{
    [Fact]
    public async Task PublishesParametersAndDeliversTypedNotificationsInOrderPerControl()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        const string firstSrc = "./first.svg?name=A%20B";
        const string nextSrc = "../next.svg";
        var notifications = new List<(string Name, string Src)>();
        var avatar = Render<MdAvatar>(p => p.Add(x => x.Src, firstSrc)
            .Add(x => x.Alt, "Portrait")
            .Add(x => x.ColorFromName, false)
            .Add(x => x.Crossorigin, MdAvatarCrossorigin.UseCredentials)
            .Add(x => x.Density, -3)
            .Add(x => x.Initials, "AL")
            .Add(x => x.Label, "Ada")
            .Add(x => x.Loading, MdAvatarLoading.Eager)
            .Add(x => x.Name, "Ada Lovelace")
            .Add(x => x.Shape, MdAvatarShape.Rounded)
            .Add(x => x.Size, "clamp(28px, 4vw, 72px)")
            .Add(x => x.OnMdLoad, (MdAvatarLoadEventArgs args) => notifications.Add(("mdLoad", args.Src)))
            .Add(x => x.OnMdError, (MdAvatarErrorEventArgs args) => notifications.Add(("mdError", args.Src))));
        avatar.WaitForAssertion(() => Assert.Single(peer.Calls, call => call.Identifier == "receive"));
        var first = peer.Calls.Single(call => call.Identifier == "receive");
        Assert.True(JsonElement.DeepEquals(Properties(first.Args[2]), JsonSerializer.SerializeToElement(new
        {
            alt = "Portrait", colorFromName = false, crossorigin = "use-credentials", density = -3,
            initials = "AL", label = "Ada", loading = "eager", name = "Ada Lovelace", shape = "rounded",
            size = "clamp(28px, 4vw, 72px)", src = firstSrc,
        })));

        var otherNotifications = new List<string>();
        var other = Render<MdAvatar>(p => p.Add(x => x.OnMdLoad, (MdAvatarLoadEventArgs args) => otherNotifications.Add(args.Src)));
        other.WaitForAssertion(() => Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "connect")));
        var endpoints = peer.Calls.Where(call => call.Identifier == "connect")
            .Select(call => Assert.IsType<DotNetObjectReference<JsControlChannel>>(call.Args[2]).Value).ToArray();

        avatar.Render(p => p.Add(x => x.Src, nextSrc).Add(x => x.Size, "large")
            .Add(x => x.Crossorigin, (MdAvatarCrossorigin?)null));
        avatar.WaitForAssertion(() => Assert.Contains(peer.Calls, call => call.Identifier == "receive"
            && Properties(call.Args[2]).GetProperty("src").GetString() == nextSrc));
        var update = Properties(peer.Calls.Last(call => call.Identifier == "receive").Args[2]);
        Assert.Equal("large", update.GetProperty("size").GetString());
        Assert.Equal("", update.GetProperty("crossorigin").GetString());

        // The browser had already admitted the first notification under the previous snapshot.
        await avatar.InvokeAsync(() => endpoints[0].ReceiveAsync(Notice("mdLoad", firstSrc)));
        await avatar.InvokeAsync(() => endpoints[0].ReceiveAsync(Notice("mdError", nextSrc, "foreign")));
        await avatar.InvokeAsync(() => endpoints[0].ReceiveAsync(Notice("mdError", nextSrc)));
        await avatar.InvokeAsync(() => endpoints[0].ReceiveAsync(Notice("mdLoad", nextSrc)));
        await other.InvokeAsync(() => endpoints[1].ReceiveAsync(Notice("mdLoad", "./other.svg")));
        Assert.Equal([("mdLoad", firstSrc), ("mdError", nextSrc), ("mdLoad", nextSrc)], notifications);
        Assert.Equal("./other.svg", Assert.Single(otherNotifications));

        await DisposeComponentsAsync();
        Assert.Equal(2, peer.Calls.Count(call => call.Identifier == "disconnect"));
        await endpoints[0].ReceiveAsync(Notice("mdLoad", nextSrc));
        Assert.Equal(3, notifications.Count);
    }

    private static JsonElement Properties(object? payload) =>
        Assert.IsType<JsonElement>(payload).GetProperty("presentation").GetProperty("properties");

    private static string Notice(string name, string src, string? childKey = null) =>
        ProtocolCodec.Serialize(new NotificationMessage(name, JsonSerializer.SerializeToElement(new { detail = new { src } }), childKey));
}
