using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Interop;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;


namespace Awc.Blazor.Tests.Components;

public sealed class MdNavigationRailTests : BunitContext
{
    [Fact]
    public async Task ProjectsTheCurrentRouteAndKeepsKeysThroughReorder()
    {
        var peer = StartServer();
        var navigation = Services.GetRequiredService<NavigationManager>();
        navigation.NavigateTo("/home");
        var rail = Render<MdNavigationRail>(p => p.Add(x => x.Label, "Workspace")
            .Add(x => x.Variant, MdNavigationRailVariant.Expanded)
            .Add(x => x.ChildContent, Tabs(("home", "/home"), ("reports", "/reports?view=latest#details"))));
        Assert.Equal("awc-navigation-rail", rail.Find("awc-shell").GetAttribute("data-awc-kind"));
        Assert.Null(rail.Instance.CreatePrerenderRequest());
        Assert.Empty(rail.FindAll("awc-navigation-rail, awc-navigation-rail-tab"));
        rail.WaitForAssertion(() => Assert.Equal("home", Active(peer)));
        Assert.Equal("expanded", Snapshots(peer).Last().Presentation.GetProperty("properties").GetProperty("variant").GetString());

        await rail.InvokeAsync(() => navigation.NavigateTo("/reports?view=archive"));
        rail.WaitForAssertion(() => Assert.Null(Active(peer)));
        await rail.InvokeAsync(() => navigation.NavigateTo("/reports?view=latest#details"));
        rail.WaitForAssertion(() => Assert.Equal("reports", Active(peer)));

        rail.Render(p => p.Add(x => x.ChildContent, Tabs(("generic", "/reports"), ("reports", "/reports?view=latest#details"))));
        rail.WaitForAssertion(() => Assert.Equal("reports", Active(peer)));
        await rail.InvokeAsync(() => navigation.NavigateTo("/reports?view=latest#different"));
        rail.WaitForAssertion(() => Assert.Equal("generic", Active(peer)));

        rail.Render(p => p.Add(x => x.ChildContent, Tabs(("reports", "/reports"), ("home", "/home"))));
        rail.WaitForAssertion(() =>
        {
            Assert.Equal(["reports", "home"], Snapshots(peer).Last().Children!.Select(child => child.Key));
            Assert.Equal("reports", Active(peer));
        });

        await rail.InvokeAsync(() => navigation.NavigateTo("/other"));
        rail.WaitForAssertion(() => Assert.Null(Active(peer)));
    }

    [Fact]
    public async Task AcceptsNativeButtonCommandsByKeyAndIgnoresRemovedTabs()
    {
        var peer = StartServer();
        var changes = new List<MdNavigationRailTabChangeEventArgs>();
        var rail = Render<MdNavigationRail>(p => p.Add(x => x.ChildContent, Tabs(("a", ""), ("b", "")))
            .Add(x => x.OnMdTabChange, changes.Add));
        rail.WaitForAssertion(() => Assert.NotEmpty(Snapshots(peer).Last().Children!));
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(
            peer.Calls.Single(call => call.Identifier == "connect").Args[2]).Value;

        async Task Command(string name, string? key, int index) =>
            Assert.Null(await rail.InvokeAsync(() => endpoint.ReceiveAsync(ProtocolCodec.Serialize(
                new CommandMessage(name, JsonSerializer.SerializeToElement(new { detail = new { index } }), key)))));

        await Command("mdTabChange", null, 0);
        await Command("mdTabChange", "a", -1);
        await Command("mdTabChange", "b", 1);
        rail.WaitForAssertion(() => Assert.Equal("b", Active(peer)));
        rail.Render(p => p.Add(x => x.ChildContent, Tabs(("a", ""))));
        rail.WaitForAssertion(() => Assert.Null(Active(peer)));
        await Command("mdTabChange", "b", 1);
        var change = Assert.Single(changes);
        Assert.Equal("b", change.Value);
        Assert.Equal(1, change.Index);
    }

    [Fact]
    public void RejectsDuplicateTabKeys()
    {
        StartServer();
        var error = Assert.Throws<InvalidOperationException>(() => Render<MdNavigationRail>(p =>
            p.Add(x => x.ChildContent, Tabs(("duplicate", "/first"), ("duplicate", "/second")))));
        Assert.Contains("unique Value", error.Message);
    }

    private static RenderFragment Tabs(params (string Value, string Href)[] tabs) => builder =>
    {
        foreach (var (value, href) in tabs)
        {
            builder.OpenComponent<MdNavigationRailTab>(0);
            builder.AddComponentParameter(1, nameof(MdNavigationRailTab.Value), value);
            builder.AddComponentParameter(2, nameof(MdNavigationRailTab.Label), value);
            builder.AddComponentParameter(3, nameof(MdNavigationRailTab.Href), href);
            builder.CloseComponent();
        }
    };

    private RecordingModule StartServer()
    {
        var module = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(module));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return module;
    }

    private static string? Active(RecordingModule peer) =>
        Snapshots(peer).Last().Children!.SingleOrDefault(child => child.Data.GetProperty("active").GetBoolean())?.Key;

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive").Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return Assert.IsType<SnapshotMessage>(message);
        }).ToArray();
}
