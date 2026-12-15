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


public sealed class MdNavigationBarTests : BunitContext
{
    [Fact]
    public void ShellOwnsOneChannelAndPublishesTheDeclaredOrder()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        var bar = Render<MdNavigationBar>(parameters => parameters
            .Add(component => component.Density, -1)
            .Add(component => component.ChildContent, Children("overview", "orders")));

        Assert.Single(bar.FindAll("awc-shell[data-awc-kind=awc-navigation-bar]"));
        Assert.Empty(bar.FindAll("awc-navigation-tab"));
        Assert.All(bar.FindComponents<MdNavigationTab>(), child => Assert.Empty(child.Nodes));
        bar.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var first = Snapshots(peer).Single();
        Assert.Equal(-1, first.Presentation.GetProperty("properties").GetProperty("density").GetInt32());
        Assert.Equal(new[] { "overview", "orders" }, first.Children!.Select(tab => tab.Key));

        bar.Render(parameters => parameters.Add(component => component.ChildContent, Children("orders", "search", "overview")));
        bar.WaitForAssertion(() => Assert.Equal(new[] { "orders", "search", "overview" },
            Snapshots(peer).Last().Children!.Select(tab => tab.Key)));
        var next = Snapshots(peer).Last();
        Assert.Equal(first.Children![1].Data.GetProperty("instance").GetString(),
            next.Children![0].Data.GetProperty("instance").GetString());
        Assert.Equal("nav-orders", next.Children![0].Data.GetProperty("id").GetString());
        Assert.Single(peer.Calls, call => call.Identifier == "connect");
    }

    private static RenderFragment Children(params string[] keys) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdNavigationTab>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdNavigationTab.Key), key);
            builder.AddComponentParameter(2, nameof(MdNavigationTab.Label), key);
            builder.AddComponentParameter(3, nameof(MdNavigationTab.Href), "/" + key);
            builder.AddComponentParameter(4, nameof(MdNavigationTab.Id), "nav-" + key);
            builder.CloseComponent();
        }
    };

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var parsed));
            return parsed;
        }).OfType<SnapshotMessage>().ToArray();
}
