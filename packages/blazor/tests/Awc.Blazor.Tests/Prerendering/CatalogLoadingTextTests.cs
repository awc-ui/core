using AngleSharp.Html.Parser;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

public sealed class CatalogLoadingTextTests
{
    private const string Loading = "Așteaptă <script>alert('x')</script> & \"continuă\"";

    private static ServiceProvider Services(string response)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor(options => options.Strings.Slow = Loading);
        var port = new CapturingPrerenderer(request => response switch
        {
            "host" => ValueTask.FromResult(AwcPrerenderResult.Host($"<{request.Tag}></{request.Tag}>")),
            "failed" => ValueTask.FromResult(AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal)),
            "throw" => throw new InvalidOperationException("provider failure"),
            "cancel" => new ValueTask<AwcPrerenderResult>(CancelAsync()),
            _ => throw new ArgumentOutOfRangeException(nameof(response)),
        });
        services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        return services.BuildServiceProvider();
    }

    private static async Task<AwcPrerenderResult> CancelAsync()
    {
        await Task.Yield();
        throw new OperationCanceledException("provider cancelled");
    }

    [Theory]
    [InlineData(false, "failed")]
    [InlineData(false, "throw")]
    [InlineData(false, "cancel")]
    [InlineData(true, "failed")]
    [InlineData(true, "throw")]
    [InlineData(true, "cancel")]
    public async Task BothManagedBasesUseConfiguredPlainTextWhenTheCatalogProviderFails(bool input, string response)
    {
        await using var services = Services(response);
        var html = input
            ? await StaticRender.HtmlAsync<MdSwitch>(services, new Dictionary<string, object?>())
            : await StaticRender.HtmlAsync<MdBadge>(services, new Dictionary<string, object?>());
        var document = new HtmlParser().ParseDocument(html);
        var status = Assert.Single(document.QuerySelectorAll("awc-shell > [data-awc-catalog-status]"));
        Assert.Equal(Loading, status.TextContent);
        Assert.Equal("status", status.GetAttribute("role"));
        Assert.Equal("polite", status.GetAttribute("aria-live"));
        Assert.Empty(document.QuerySelectorAll("script"));
        var host = Assert.Single(document.QuerySelectorAll("awc-shell > [data-awc-catalog-unrendered]"));
        Assert.Equal("awc-catalog", host.GetAttribute("inert"));
        Assert.Equal(input ? "awc-switch" : "awc-badge", host.LocalName);
    }

    [Theory]
    [InlineData("host", 1)]
    [InlineData("failed", 3)]
    [InlineData("throw", 3)]
    [InlineData("cancel", 3)]
    public async Task RadioGroupAndFailedMembersShareConfiguredPlainText(string response, int statusCount)
    {
        await using var services = Services(response);
        RenderFragment members = builder =>
        {
            foreach (var key in new[] { "one", "two" })
            {
                builder.OpenComponent<MdRadio>(0);
                builder.SetKey(key);
                builder.AddComponentParameter(1, nameof(MdRadio.Key), key);
                builder.CloseComponent();
            }
        };
        var html = await StaticRender.HtmlAsync<MdRadioGroup>(services, new Dictionary<string, object?>
        {
            [nameof(MdRadioGroup.Name)] = "group",
            [nameof(MdRadioGroup.Value)] = "two",
            [nameof(MdRadioGroup.ChildContent)] = members,
        });
        var document = new HtmlParser().ParseDocument(html);
        var statuses = document.QuerySelectorAll("[data-awc-catalog-status]");
        Assert.Equal(statusCount, statuses.Length);
        Assert.All(statuses, status =>
        {
            Assert.Equal(Loading, status.TextContent);
            Assert.Equal("status", status.GetAttribute("role"));
            Assert.Equal("polite", status.GetAttribute("aria-live"));
        });
        Assert.Empty(document.QuerySelectorAll("script"));
        var group = Assert.Single(document.QuerySelectorAll("awc-shell[data-awc-kind=div] > div[role=radiogroup]"));
        Assert.Equal("awc-catalog", group.GetAttribute("inert"));
        Assert.Equal(2, group.QuerySelectorAll("awc-radio").Length);
    }
}
