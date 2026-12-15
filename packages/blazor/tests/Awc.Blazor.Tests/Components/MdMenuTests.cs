using System.Text.Json;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Protocol;
using Awc.Blazor.Tests.Interop;
using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using Xunit;

namespace Awc.Blazor.Tests.Components;


public sealed class MdMenuTests : BunitContext
{
    [Fact]
    public void OneShellPublishesDirectGroupAndSubmenuRegistrations()
    {
        var peer = new RecordingModule();
        Services.AddAwcBlazor();
        Services.AddScoped<IJSRuntime>(_ => new RecordingLibraryRuntime(peer));
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));

        RenderFragment content = builder =>
        {
            builder.OpenComponent<MdMenuItemGroup>(0);
            builder.AddComponentParameter(1, nameof(MdMenuItemGroup.Key), "group");
            builder.AddComponentParameter(2, nameof(MdMenuItemGroup.ChildContent), Item("copy"));
            builder.CloseComponent();
            builder.OpenComponent<MdSubMenuItem>(3);
            builder.AddComponentParameter(4, nameof(MdSubMenuItem.Key), "more");
            builder.AddComponentParameter(5, nameof(MdSubMenuItem.Headline), "More");
            builder.AddComponentParameter(6, nameof(MdSubMenuItem.ChildContent), Item("export"));
            builder.CloseComponent();
        };
        var menu = Render<MdMenu>(parameters => parameters
            .Add(component => component.Anchor, "trigger")
            .Add(component => component.ChildContent, content));

        Assert.Single(menu.FindAll("awc-shell[data-awc-kind=awc-menu]"));
        Assert.Empty(menu.FindAll("awc-menu-item,awc-menu-item-group,awc-sub-menu-item"));
        menu.WaitForAssertion(() =>
        {
            Assert.Single(peer.Calls, call => call.Identifier == "connect");
            var snapshot = peer.Calls.Where(call => call.Identifier == "receive")
                .Select(call =>
                {
                    Assert.True(ProtocolCodec.TryParseToScript(
                        Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var parsed));
                    return parsed;
                }).OfType<SnapshotMessage>().Last();
            var children = Assert.IsAssignableFrom<IReadOnlyList<ChildEntry>>(snapshot.Children);
            Assert.Equal(new[] { "group", "more" }, children.Select(child => child.Key));
            Assert.Equal("copy", children[0].Data.GetProperty("children")[0].GetProperty("key").GetString());
            Assert.Equal("export", children[1].Data.GetProperty("children")[0].GetProperty("key").GetString());
        });
    }

    private static RenderFragment Item(string key) => builder =>
    {
        builder.OpenComponent<MdMenuItem>(0);
        builder.AddComponentParameter(1, nameof(MdMenuItem.Key), key);
        builder.AddComponentParameter(2, nameof(MdMenuItem.Headline), key);
        builder.CloseComponent();
    };
}
