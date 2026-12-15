using System.Net;
using System.Text.Json;
using AngleSharp.Html.Parser;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

public sealed class MdNavigationRailPrerenderTests
{
    private sealed class Navigation : NavigationManager
    {
        public Navigation() => Initialize("https://example.test/", "https://example.test/reports");
    }

    private static ServiceProvider Services(IAwcPrerenderer port)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor();
        services.AddSingleton<NavigationManager, Navigation>();
        services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        return services.BuildServiceProvider();
    }

    private static AwcPrerenderResult Echo(AwcPrerenderRequest request) => AwcPrerenderResult.Host(
        $"<awc-navigation-rail><output>{WebUtility.HtmlEncode(((AwcCatalogPrerenderRequest)request).Snapshot.GetRawText())}</output></awc-navigation-rail>");

    private static JsonElement Snapshot(string html) => JsonDocument.Parse(
        new HtmlParser().ParseDocument(html).QuerySelector("awc-shell > awc-navigation-rail > output")!.TextContent).RootElement.Clone();

    private static RenderFragment Tabs(bool updated) => builder =>
    {
        var tabs = updated
            ? new[] { ("reports", "Updated reports", "/reports"), ("new", "New destination", "/new") }
            : new[] { ("home", "Home", "/home"), ("reports", "Reports", "/reports") };
        foreach (var (value, label, href) in tabs)
        {
            builder.OpenComponent<MdNavigationRailTab>(0);
            builder.SetKey(value);
            builder.AddComponentParameter(1, nameof(MdNavigationRailTab.Value), value);
            builder.AddComponentParameter(2, nameof(MdNavigationRailTab.Label), label);
            builder.AddComponentParameter(3, nameof(MdNavigationRailTab.Href), href);
            builder.CloseComponent();
        }
    };

    // Begin rendering separately so timeout still disposes the renderer and any queued rail renders.
    // A WaitAsync around an entire RenderComponentAsync helper would leave a render loop running.
    private static async Task<string> Render<T>(IServiceProvider services, Dictionary<string, object?> parameters) where T : IComponent
    {
        await using var scope = services.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, scope.ServiceProvider.GetRequiredService<ILoggerFactory>());
        var root = await renderer.Dispatcher.InvokeAsync(() => renderer.BeginRenderingComponent<T>(ParameterView.FromDictionary(parameters)));
        await root.QuiescenceTask.WaitAsync(TimeSpan.FromSeconds(2), TestContext.Current.CancellationToken);
        return await renderer.Dispatcher.InvokeAsync(root.ToHtmlString);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task NonemptyStaticRailReachesQuiescenceWithoutRepeatingAnEqualSnapshot(bool asynchronousProvider)
    {
        var port = new CapturingPrerenderer(async request =>
        {
            if (asynchronousProvider) await Task.Yield();
            return Echo(request);
        });
        await using var services = Services(port);
        var html = await Render<MdNavigationRail>(services, new()
        {
            [nameof(MdNavigationRail.Label)] = "Workspace",
            [nameof(MdNavigationRail.Variant)] = MdNavigationRailVariant.Expanded,
            [nameof(MdNavigationRail.ChildContent)] = Tabs(false),
        });
        var final = Snapshot(html);
        var request = Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests));
        Assert.True(JsonElement.DeepEquals(request.Snapshot, final));
        Assert.Equal("expanded", final.GetProperty("presentation").GetProperty("properties").GetProperty("variant").GetString());
        var children = final.GetProperty("children").EnumerateArray().ToArray();
        Assert.Equal(new[] { "home", "reports" }, children.Select(child => child.GetProperty("key").GetString()));
        Assert.Equal("reports", Assert.Single(children, child => child.GetProperty("data").GetProperty("active").GetBoolean()).GetProperty("key").GetString());
    }

    [Fact]
    public async Task AsyncParentStillRefreshesStaticDestinationRegistrationAndRouteSelection()
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(Echo(request)));
        await using var services = Services(port);
        var html = await Render<AsyncRailParent>(services, []);
        var final = Snapshot(html);
        Assert.Equal(2, port.Requests.Count);
        Assert.True(JsonElement.DeepEquals(((AwcCatalogPrerenderRequest)port.Requests[^1]).Snapshot, final));
        var children = final.GetProperty("children").EnumerateArray().ToArray();
        Assert.Equal(new[] { "reports", "new" }, children.Select(child => child.GetProperty("key").GetString()));
        Assert.Equal("Updated reports", children[0].GetProperty("data").GetProperty("label").GetString());
        Assert.True(children[0].GetProperty("data").GetProperty("active").GetBoolean());
        Assert.False(children[1].GetProperty("data").GetProperty("active").GetBoolean());
    }

    public sealed class AsyncRailParent : ComponentBase
    {
        private bool _ready;
        protected override async Task OnInitializedAsync()
        {
            await Task.Delay(20);
            _ready = true;
        }
        protected override void BuildRenderTree(RenderTreeBuilder builder)
        {
            builder.OpenComponent<MdNavigationRail>(0);
            builder.AddComponentParameter(1, nameof(MdNavigationRail.Label), "Workspace");
            builder.AddComponentParameter(2, nameof(MdNavigationRail.ChildContent), Tabs(_ready));
            builder.CloseComponent();
        }
    }
}
