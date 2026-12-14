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

public sealed class MdBreadcrumbsTests : BunitContext
{
    [Fact]
    public void StaticCatalogSnapshotShowsRecoverableLoadingWithoutInteractiveAttach()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("Static", isInteractive: false));
        var trail = Render<MdBreadcrumbs>(p => p.Add(x => x.ChildContent, Declare(["home", "current"])));

        Assert.Null(typeof(MdBreadcrumbs).GetCustomAttribute<ExperimentalAttribute>());
        Assert.Null(typeof(MdBreadcrumbItem).GetCustomAttribute<ExperimentalAttribute>());
        trail.WaitForAssertion(() => Assert.Equal(new AwcUiStrings().Slow, trail.Find("[data-awc-catalog-status][role=status]").TextContent));
        var shell = trail.Find("awc-shell");
        Assert.NotNull(shell.QuerySelector("awc-breadcrumbs[data-awc-catalog-pending]"));
        Assert.Equal("awc-breadcrumbs", shell.GetAttribute("data-awc-kind"));
        Assert.False(shell.HasAttribute("data-awc-attach"));
        Assert.DoesNotContain("current", trail.Markup);
    }

    [Fact]
    public void RequiresActiveInteractiveServer()
    {
        Services.AddAwcTestDiagnostics(development: false);
        SetRendererInfo(new RendererInfo("WebAssembly", isInteractive: true));
        Assert.Contains("Interactive Server",
            Assert.Throws<InvalidOperationException>(() => Render<MdBreadcrumbs>()).Message);
    }

    [Fact]
    public async Task RegistersTypedCrumbsAndDispatchesBoundedKeyedCommands()
    {
        var peer = StartServer();
        var childSelections = new List<MdBreadcrumbItemSelectEventArgs>();
        var selections = new List<MdBreadcrumbItemSelectEventArgs>();
        var expansions = new List<MdBreadcrumbsExpandEventArgs>();
        var trail = Render<MdBreadcrumbs>(p => p
            .Add(x => x.MaxItems, 3)
            .Add(x => x.ChildContent, Declare(["home", "restricted", "current"], childSelections.Add))
            .Add(x => x.OnItemSelect, selections.Add)
            .Add(x => x.OnMdExpand, expansions.Add));
        trail.WaitForAssertion(() => Assert.Equal(["home", "restricted", "current"], Snapshot(peer).Children!.Select(x => x.Key)));
        Assert.Empty(trail.FindAll("awc-breadcrumb-item"));
        var home = Snapshot(peer).Children![0].Data;
        Assert.Equal("<home>", home.GetProperty("label").GetString());
        Assert.False(home.TryGetProperty("current", out _));
        Assert.Equal(3, Snapshot(peer).Presentation.GetProperty("properties").GetProperty("maxItems").GetInt32());

        foreach (var key in new[] { "current", "restricted", "absent", "home" })
        {
            await Receive(peer, new CommandMessage("mdSelect", Json("""{"detail":{"href":"/forged"}}"""), key));
        }
        Assert.Equal("/home", Assert.Single(selections).Href);
        Assert.Equal("home", Assert.Single(childSelections).Key);
        Assert.Equal("<home>", selections[0].Label);

        await Receive(peer, new CommandMessage("mdExpand", Json("""{"detail":{"expanded":true,"itemCount":3}}""")));
        Assert.True(Assert.Single(expansions).Expanded);
        Assert.Equal(3, expansions[0].ItemCount);

        var rows = new[] { new MdBreadcrumbItemData("current", "Repositioned") { Href = "/new" },
            new MdBreadcrumbItemData("home", "New current") { Href = "/old" } };
        trail.Render(p => p.Add(x => x.Items, rows));
        trail.WaitForAssertion(() => Assert.Equal(["current", "home"], Snapshot(peer).Children!.Select(x => x.Key)));
        await Receive(peer, new CommandMessage("mdSelect", Json("""{"detail":{}}"""), "home"));
        await Receive(peer, new CommandMessage("mdSelect", Json("""{"detail":{}}"""), "current"));
        Assert.Equal(["/home", "/new"], selections.Select(args => args.Href));
        Assert.Single(childSelections);
    }

    [Fact]
    public void RejectsNestedDeclarations()
    {
        StartServer();
        Assert.Throws<InvalidOperationException>(() => Render<MdBreadcrumbs>(p =>
            p.Add(x => x.ChildContent, builder =>
            {
                builder.OpenElement(0, "div");
                builder.AddContent(1, Declare(["nested"]));
                builder.CloseElement();
            })));
    }

    private static RenderFragment Declare(string[] keys, Action<MdBreadcrumbItemSelectEventArgs>? select = null) => builder =>
    {
        foreach (var key in keys)
        {
            builder.OpenComponent<MdBreadcrumbItem>(0);
            builder.SetKey(key);
            builder.AddComponentParameter(1, nameof(MdBreadcrumbItem.Key), key);
            builder.AddComponentParameter(2, nameof(MdBreadcrumbItem.Label), $"<{key}>");
            builder.AddComponentParameter(3, nameof(MdBreadcrumbItem.Href), $"/{key}");
            builder.AddComponentParameter(4, nameof(MdBreadcrumbItem.Disabled), key == "restricted");
            if (select is not null)
            {
                builder.AddComponentParameter(5, nameof(MdBreadcrumbItem.OnMdSelect), EventCallback.Factory.Create(new object(), select));
            }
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

    private static async Task Receive(RecordingModule peer, CommandMessage message)
    {
        var endpoint = Assert.IsType<DotNetObjectReference<JsControlChannel>>(peer.Calls[0].Args[2]).Value;
        Assert.Null(await endpoint.ReceiveAsync(ProtocolCodec.Serialize(message)));
    }

    private static SnapshotMessage Snapshot(RecordingModule peer) => peer.Calls
        .Where(call => call.Identifier == "receive")
        .Select(call =>
        {
            Assert.True(ProtocolCodec.TryParseToScript(Assert.IsType<JsonElement>(call.Args[2]).GetRawText(), out var message));
            return message;
        })
        .OfType<SnapshotMessage>().Last();

    private static JsonElement Json(string text)
    {
        using var document = JsonDocument.Parse(text);
        return document.RootElement.Clone();
    }
}
