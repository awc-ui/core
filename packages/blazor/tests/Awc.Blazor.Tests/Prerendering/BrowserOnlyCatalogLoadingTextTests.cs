using AngleSharp.Html.Parser;
using Awc.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

public sealed class BrowserOnlyCatalogLoadingTextTests
{
    [Theory]
    [InlineData("Încă se încarcă — așteptați")]
    [InlineData("Încă <script id=attack>alert(1)</script> & \"date\"")]
    [InlineData(null)]
    public async Task PublicCatalogComponentUsesConfiguredSlowAsPlainText(string? configured)
    {
        var slow = configured ?? new AwcBlazorOptions().Strings.Slow;
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor(options => options.Strings.Slow = slow);
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, scope.ServiceProvider.GetRequiredService<ILoggerFactory>());
        var html = await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var rendered = await renderer.RenderComponentAsync<MdMeter>(ParameterView.Empty);
            return rendered.ToHtmlString();
        });
        var document = new HtmlParser().ParseDocument(html);
        var status = Assert.Single(document.QuerySelectorAll("[data-awc-catalog-status]"));
        Assert.Equal(slow, status.TextContent);
        Assert.Equal("status", status.GetAttribute("role"));
        Assert.NotNull(document.QuerySelector("awc-meter[data-awc-catalog-unrendered]"));
        Assert.Null(document.QuerySelector("script, #attack"));
        Assert.DoesNotContain("Actions become available", html);
    }
}
