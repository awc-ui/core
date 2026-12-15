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

public sealed class MdAppBarTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var bar = Render<MdAppBar>(p => p.Add(x => x.Headline, "Static"));
        bar.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, bar.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = bar.Find("awc-shell");
        Assert.Equal("awc-app-bar", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.NotNull(shell.QuerySelector("awc-app-bar[data-awc-catalog-pending]"));
        Assert.Null(typeof(MdAppBar).GetCustomAttribute<ExperimentalAttribute>());
    }

    [Fact]
    public void InteractiveWebAssemblyIsRejected()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));
        Assert.Contains("Interactive Server", Assert.Throws<InvalidOperationException>(() => Render<MdAppBar>()).Message);
    }

    [Fact]
    public void LeadingIconRequiresAnAccessibleLabel()
    {
        StartServer();
        var error = Assert.Throws<ArgumentException>(() => Render<MdAppBar>(p => p
            .Add(x => x.LeadingIcon, "menu")
            .Add(x => x.LeadingIconLabel, " ")));
        Assert.Equal(nameof(MdAppBar.LeadingIconLabel), error.ParamName);
    }

    [Fact]
    public async Task PublishesTypedPresentationAndRoutesOnlyItsLeadingCommand()
    {
        var peer = StartServer();
        var activations = 0;
        var bar = Render<MdAppBar>(p => p
            .Add(x => x.Headline, "Project <Planning>")
            .Add(x => x.Subtitle, "Workspace")
            .Add(x => x.Variant, MdAppBarVariant.Large)
            .Add(x => x.TitleAlignment, MdAppBarTitleAlignment.Center)
            .Add(x => x.LeadingIcon, "menu")
            .Add(x => x.LeadingIconLabel, "Open navigation")
            .Add(x => x.Scrolled, true)
            .Add(x => x.OnMdLeadingClick, _ => activations++));

        bar.WaitForAssertion(() => Assert.Single(Snapshots(peer)));
        var snapshot = Snapshots(peer).Single().Presentation;
        var props = snapshot.GetProperty("properties");
        Assert.Equal("Project <Planning>", props.GetProperty("headline").GetString());
        Assert.Equal("Workspace", props.GetProperty("subtitle").GetString());
        Assert.Equal("large", props.GetProperty("variant").GetString());
        Assert.Equal("center", props.GetProperty("titleAlignment").GetString());
        Assert.Equal("menu", props.GetProperty("leadingIcon").GetString());
        Assert.Equal("Open navigation", props.GetProperty("leadingIconLabel").GetString());
        Assert.True(props.GetProperty("scrolled").GetBoolean());
        Assert.False(props.TryGetProperty("searchValue", out _));
        Assert.Equal("awc-app-bar", bar.Find("awc-shell").GetAttribute("data-awc-kind"));

        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        var payload = JsonSerializer.SerializeToElement(new { detail = new { } });
        foreach (var command in new[]
        {
            new CommandMessage("mdSearchActivate", payload),
            new CommandMessage("mdLeadingClick", payload, "child"),
            new CommandMessage("mdLeadingClick", payload),
        })
        {
            await endpoint.ReceiveAsync(ProtocolCodec.Serialize(command));
        }
        Assert.Equal(1, activations);

        bar.Render(p => p.Add(x => x.Headline, "Renamed").Add(x => x.Variant, MdAppBarVariant.Small));
        bar.WaitForAssertion(() => Assert.Equal(2, Snapshots(peer).Length));
        var changed = Snapshots(peer).Last().Presentation.GetProperty("properties");
        Assert.Equal("Renamed", changed.GetProperty("headline").GetString());
        Assert.Equal("small", changed.GetProperty("variant").GetString());
        Assert.Single(peer.Calls, call => call.Identifier == "connect");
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

    private static SnapshotMessage[] Snapshots(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .OfType<SnapshotMessage>()
        .ToArray();
}
