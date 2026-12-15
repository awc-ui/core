using System.Collections.Concurrent;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Awc.Blazor.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace Awc.Blazor.Ssr.Tests;

// Public components construct the actual managed snapshots. No fake prerenderer,
// handcrafted request JSON, or friend API participates in these roundtrips.
public sealed class CatalogRoundTripTests
{
    [Fact]
    public Task ActualStandaloneAndGroupedRadiosRenderThroughThePrivateWorker() => WithWorker(async services =>
    {
        foreach (var selected in new string?[] { "one", "two\r\n\"<&", null, "unmatched" })
        {
            var keys = new[] { "one", "two\r\n\"<&" };
            var children = Siblings(keys.Select(key => Child<MdRadio>(
                ("Key", key), ("SubmissionValue", "wire-value"),
                ("AdditionalAttributes", new Dictionary<string, object> { ["aria-label"] = key }))).ToArray());
            var html = await Render<MdRadioGroup>(services, ("Name", "choice[\"]"), ("Value", selected), ("ChildContent", children));
            var radios = Elements(html, "awc-radio");
            Assert.Equal(2, radios.Length);
            for (var index = 0; index < radios.Length; index++)
                AssertRadio(radios[index], keys[index], selected == keys[index], "choice[\"]", "wire-value");
            Assert.DoesNotContain("data-awc-catalog-unrendered", html);
        }
        foreach (var selected in new[] { false, true })
        {
            var html = await Render<MdRadio>(services, ("Name", "receipt"), ("Value", selected), ("SubmissionValue", ""));
            AssertRadio(Assert.Single(Elements(html, "awc-radio")), "radio", selected, "receipt", "");
            Assert.DoesNotContain("data-awc-catalog-unrendered", html);
        }
    });

    [Fact]
    public Task ActualNavigationUsesManagedRouteContextAndSelectsBeforeAttachment() => WithWorker(async services =>
    {
        var children = Siblings(
            Child<MdNavigationTab>(("Key", "home"), ("Label", "Home"), ("Href", "home")),
            Child<MdNavigationTab>(("Key", "reports"), ("Label", "Reports"), ("Href", "reports?view=new")));
        var html = await Render<MdNavigationBar>(services, ("ActiveIndex", 0), ("ChildContent", children),
            ("AdditionalAttributes", new Dictionary<string, object> { ["data-awc-navigation-location"] = "https://untrusted.test/home" }));
        var host = Assert.Single(Elements(html, "awc-navigation-bar"));
        AssertShadow(host);
        Assert.Equal("1", Attribute(host.Attributes, "active-index"));
        var tabs = Elements(host.Content, "awc-navigation-tab");
        Assert.Equal(2, tabs.Length);
        Assert.All(tabs, AssertShadow);
        Assert.DoesNotContain("aria-current=\"page\"", tabs[0].Content);
        Assert.Contains("aria-current=\"page\"", tabs[1].Content);
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    });

    [Fact]
    public Task ActualStepperEmitsOneAdoptableContentCarrierPerStep() => WithWorker(async services =>
    {
        var html = await Render<MdStepper>(services, ("Value", "one"), ("ChildContent", Siblings(
            Child<MdStep>(("Key", "one"), ("Label", "One"), ("ContentText", "Step <content>"), ("Completed", true)),
            Child<MdStep>(("Key", "two"), ("Label", "Two"), ("ContentText", (object?)null)))));
        var host = Assert.Single(Elements(html, "awc-stepper"));
        AssertShadow(host);
        var steps = Elements(host.Content, "awc-step");
        Assert.Equal(2, steps.Length);
        Assert.All(steps, AssertShadow);
        Assert.Equal("one", Attribute(steps[0].Attributes, "data-awc-child-key"));
        Assert.Single(Regex.Matches(steps[0].Content, "data-awc-stepper-panel(?:=\"\"|(?=\\s|>))", RegexOptions.None, TimeSpan.FromSeconds(1)).Cast<Match>());
        Assert.Contains("Step &lt;content&gt;", steps[0].Content);
        Assert.DoesNotContain("data-awc-stepper-panel", steps[1].Content);
        using var props = JsonDocument.Parse(Attribute(steps[0].Attributes, "data-awc-catalog-props")!);
        Assert.True(props.RootElement.GetProperty("completed").GetBoolean());
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    });

    [Fact]
    public Task ActualSearchHasItsSupportedEditableShapeBeforeAttachment() => WithWorker(async services =>
    {
        var html = await Render<MdSearch>(services, ("Value", "book"), ("Placeholder", "Find a book"));
        var host = Assert.Single(Elements(html, "awc-search"));
        AssertShadow(host);
        Assert.Equal("docked", Attribute(host.Attributes, "layout"));
        Assert.Equal("bar", Attribute(host.Attributes, "trigger"));
        var inputs = Regex.Matches(host.Content, "<input\\b[^>]*>", RegexOptions.None, TimeSpan.FromSeconds(1));
        var input = Assert.Single(inputs.Cast<Match>(), match => Attribute(match.Value, "part") == "input");
        Assert.Equal("search", Attribute(input.Value, "type"));
        Assert.Equal("book", Attribute(input.Value, "value"));
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    });

    [Theory]
    [InlineData("awc-multi-select", "awc-select-option")]
    [InlineData("awc-accordion", "awc-accordion-item")]
    [InlineData("awc-stepper", "awc-step")]
    [InlineData("awc-segmented-button-set", "awc-segmented-button")]
    [InlineData("awc-list", "awc-list-item")]
    [InlineData("awc-breadcrumbs", "awc-breadcrumb-item")]
    [InlineData("awc-transfer-list", "")]
    public Task ActualOpaqueKeysRenderThroughThePrivateWorker(string tag, string childTag) => WithWorker(async services =>
    {
        var keys = new[] { " ", "\r\n\t" };
        var selected = new[] { keys[1] };
        var html = tag switch
        {
            "awc-multi-select" => await Render<MdMultiSelect>(services, ("Value", selected), ("ChildContent", Siblings(keys.Select(key => Child<MdSelectOption>(("Value", key), ("Label", "Option"))).ToArray()))),
            "awc-accordion" => await Render<MdAccordion>(services, ("Value", selected), ("ChildContent", Siblings(keys.Select(key => Child<MdAccordionItem>(("Key", key), ("Headline", "Item"))).ToArray()))),
            "awc-stepper" => await Render<MdStepper>(services, ("Value", keys[1]), ("ChildContent", Siblings(keys.Select(key => Child<MdStep>(("Key", key), ("Label", "Step"))).ToArray()))),
            "awc-segmented-button-set" => await Render<MdSegmentedButtonSet>(services, ("Value", selected), ("ChildContent", Siblings(keys.Select(key => Child<MdSegmentedButton>(("Value", key), ("Label", "Segment"))).ToArray()))),
            "awc-list" => await Render<MdList>(services, ("ChildContent", Siblings(keys.Select(key => Child<MdListItem>(("Key", key), ("Headline", "Row"))).ToArray()))),
            "awc-breadcrumbs" => await Render<MdBreadcrumbs>(services, ("ChildContent", Siblings(keys.Select(key => Child<MdBreadcrumbItem>(("Key", key), ("Label", "Crumb"))).ToArray()))),
            "awc-transfer-list" => await Render<MdTransferList>(services, ("Value", selected), ("Items", keys.Select(key => new MdTransferListItem(key, "Item")).ToArray())),
            _ => throw new ArgumentOutOfRangeException(nameof(tag)),
        };
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
        var host = Assert.Single(Elements(html, tag));
        AssertShadow(host);
        using var props = JsonDocument.Parse(Attribute(host.Attributes, "data-awc-catalog-props")!);
        if (tag == "awc-transfer-list")
            Assert.Equal(keys, props.RootElement.GetProperty("items").EnumerateArray().Select(item => item.GetProperty("value").GetString()).ToArray());
        else
        {
            var children = Elements(host.Content, childTag);
            Assert.Equal(keys, children.Select(child => Attribute(child.Attributes, "data-awc-child-key")).ToArray());
            Assert.All(children, AssertShadow);
        }
        if (tag == "awc-stepper") Assert.Equal(keys[1], props.RootElement.GetProperty("activeKey").GetString());
        else if (tag is not ("awc-list" or "awc-breadcrumbs"))
            Assert.Equal(selected, props.RootElement.GetProperty("value").EnumerateArray().Select(item => item.GetString()).ToArray());
        Assert.Equal(keys[1], Assert.Single(selected));
    });

    [Theory]
    [InlineData("empty")]
    [InlineData("missing")]
    [InlineData("mixed")]
    [InlineData("valid")]
    [InlineData("disabled")]
    public Task ActualMultiSelectProjectsAvailableValuesAndInitialValidation(string scenario) => WithWorker(async services =>
    {
        string[] selected = scenario switch
        {
            "empty" => [],
            "mixed" => ["missing", "disabled", "one", " "],
            "valid" => ["one"],
            _ => ["missing"],
        };
        var authored = selected.ToArray();
        string[] expected = scenario == "mixed" ? ["disabled", "one", " "] : scenario == "valid" ? ["one"] : [];
        var message = scenario is "disabled" or "valid" ? "" : scenario == "empty"
            ? "Please select at least one option." : "One or more selected options are no longer available.";
        var html = await Render<MdMultiSelect>(services, ("Value", selected), ("Required", true), ("Disabled", scenario == "disabled"),
            ("ChildContent", Siblings(
                Child<MdSelectOption>(("Value", "one"), ("Label", "One")),
                Child<MdSelectOption>(("Value", "disabled"), ("Label", "Disabled choice"), ("Disabled", true)),
                Child<MdSelectOption>(("Value", " "), ("Label", "Space choice")))));
        var host = Assert.Single(Elements(html, "awc-multi-select"));
        AssertShadow(host);
        using var props = JsonDocument.Parse(Attribute(host.Attributes, "data-awc-catalog-props")!);
        Assert.Equal(expected, props.RootElement.GetProperty("value").EnumerateArray().Select(item => item.GetString()).ToArray());
        Assert.Equal(message.Length > 0, props.RootElement.GetProperty("error").GetBoolean());
        Assert.Equal(message, props.RootElement.GetProperty("errorText").GetString());
        var field = Assert.Single(Elements(host.Content, "awc-text-field"));
        AssertShadow(field);
        Assert.Equal(message.Length > 0, (Attribute(field.Attributes, "class") ?? "").Split(' ').Contains("md-text-field--error"));
        var content = Regex.Replace(field.Content, "<style\\b[^>]*>[\\s\\S]*?</style>", "", RegexOptions.None, TimeSpan.FromSeconds(1));
        if (message.Length > 0) Assert.Contains(message, WebUtility.HtmlDecode(content));
        else
        {
            Assert.DoesNotContain("Please select at least one option.", content);
            Assert.DoesNotContain("One or more selected options are no longer available.", content);
        }
        Assert.Equal(authored, selected);
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    });

    [Theory]
    [InlineData("awc-rating", "max", 64, 5)]
    [InlineData("awc-otp-field", "length", 64, 6)]
    public Task ActualNumericWorkLimitsFallbackAndKeepTheWorkerUsable(string tag, string property, int ceiling, int ordinary) => WithWorker(async services =>
    {
        Task<string> RenderCount(int count) => tag switch
        {
            "awc-rating" => Render<MdRating<int>>(services, ("Max", count), ("Value", 0)),
            "awc-otp-field" => Render<MdOtpField>(services, ("Length", count), ("Value", "")),
            _ => throw new ArgumentOutOfRangeException(nameof(tag)),
        };
        var boundary = await RenderCount(ceiling);
        var host = Assert.Single(Elements(boundary, tag));
        AssertShadow(host);
        using var props = JsonDocument.Parse(Attribute(host.Attributes, "data-awc-catalog-props")!);
        Assert.Equal(ceiling, props.RootElement.GetProperty(property).GetInt32());
        Assert.DoesNotContain("data-awc-catalog-unrendered", boundary);

        var rejected = await RenderCount(ceiling + 1);
        Assert.Contains("data-awc-catalog-unrendered", rejected);
        Assert.DoesNotContain("shadowrootmode", rejected);

        var followup = await RenderCount(ordinary);
        AssertShadow(Assert.Single(Elements(followup, tag)));
        Assert.DoesNotContain("data-awc-catalog-unrendered", followup);
    }, expectedMalformed: 1);

    [Fact]
    public Task ActualSkeletonAtItsExistingManagedCeilingRendersThroughTheWorker() => WithWorker(async services =>
    {
        // The public managed component already restricts Lines to 1..100.
        // The private Node ceiling also protects requests made without that API.
        var html = await Render<MdSkeleton>(services, ("Lines", 100));
        var host = Assert.Single(Elements(html, "awc-skeleton"));
        AssertShadow(host);
        using var props = JsonDocument.Parse(Attribute(host.Attributes, "data-awc-catalog-props")!);
        Assert.Equal(100, props.RootElement.GetProperty("lines").GetInt32());
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    });

    [Theory]
    [InlineData("Încă se încarcă — așteptați")]
    [InlineData("Încă <script id=attack>alert(1)</script> & \"date\"")]
    public Task ActualWorkerUsesConfiguredSlowAsEscapedStatus(string slow) => WithWorker(async services =>
    {
        var html = await Render<MdMeter>(services, ("Label", "Storage"), ("Value", 42d));
        var host = Assert.Single(Elements(html, "awc-meter"));
        AssertShadow(host);
        Assert.True(HasAttribute(host.Attributes, "data-awc-catalog-readable"));
        Assert.False(HasAttribute(host.Attributes, "inert"));
        var status = Assert.Single(Elements(html, "span"), element => HasAttribute(element.Attributes, "data-awc-catalog-status"));
        Assert.Equal(slow, WebUtility.HtmlDecode(status.Content));
        Assert.DoesNotContain("<script", html);
        Assert.DoesNotContain("actions become available", html);
    }, configure: options => options.Strings.Slow = slow);

    [Theory]
    [InlineData("oversized")]
    [InlineData("nul")]
    [InlineData("surrogate")]
    public Task ActualWorkerBoundsConfiguredLoadingTextBeforeCoreAndAllowsFollowup(string scenario) => WithWorker(async services =>
    {
        var rejected = await Render<MdMeter>(services);
        Assert.Contains("data-awc-catalog-unrendered", rejected);
        Assert.DoesNotContain("shadowrootmode", rejected);
        services.GetRequiredService<IOptions<AwcBlazorOptions>>().Value.Strings.Slow = "Încă se încarcă";
        var followup = await Render<MdMeter>(services);
        AssertShadow(Assert.Single(Elements(followup, "awc-meter")));
        var status = Assert.Single(Elements(followup, "span"), element => HasAttribute(element.Attributes, "data-awc-catalog-status"));
        Assert.Equal("Încă se încarcă", WebUtility.HtmlDecode(status.Content));
    }, configure: options => options.Strings.Slow = scenario switch
    {
        "oversized" => new string('x', 8193),
        "nul" => "bad\0text",
        _ => "bad\ud800text",
    });

    private static void AssertRadio(Element radio, string key, bool selected, string name, string value)
    {
        AssertShadow(radio);
        Assert.Equal(key, Attribute(radio.Attributes, "data-awc-child-key"));
        Assert.Equal(selected ? "true" : "false", Attribute(radio.Attributes, "aria-checked"));
        Assert.Equal(name, Attribute(radio.Attributes, "name"));
        using var props = JsonDocument.Parse(Attribute(radio.Attributes, "data-awc-catalog-props")!);
        Assert.Equal(selected, props.RootElement.GetProperty("checked").GetBoolean());
        Assert.Equal(value, props.RootElement.GetProperty("value").GetString());
        var input = Assert.Single(Regex.Matches(radio.Content, "<input\\b[^>]*>", RegexOptions.None, TimeSpan.FromSeconds(1)).Cast<Match>());
        Assert.Equal(selected, Regex.IsMatch(input.Value, "\\schecked(?:[\\s=>])", RegexOptions.None, TimeSpan.FromSeconds(1)));
    }

    private static async Task WithWorker(Func<IServiceProvider, Task> test, int expectedMalformed = 0, Action<AwcBlazorOptions>? configure = null)
    {
        var builder = Host.CreateApplicationBuilder();
        using var logs = new WorkerLog();
        builder.Logging.SetMinimumLevel(LogLevel.Debug).AddProvider(logs);
        builder.Services.AddSingleton<NavigationManager, Navigation>();
        if (configure is not null) builder.Services.AddAwcBlazor(configure);
        builder.Services.AddAwcBlazorSsr(options => options.NodePath = Environment.GetEnvironmentVariable("AWC_SSR_TEST_NODE"));
        using var host = builder.Build();
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        budget.CancelAfter(TimeSpan.FromSeconds(15));
        var privateAssets = Path.Combine(AppContext.BaseDirectory, "awc-ssr");
        Assert.Equal(File.ReadAllText(Path.Combine(privateAssets, "hydrate.sha256")).Trim().ToUpperInvariant(),
            Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(Path.Combine(privateAssets, "hydrate", "index.mjs")))));
        await host.StartAsync(budget.Token);
        try
        {
            await using var scope = host.Services.CreateAsyncScope();
            var port = scope.ServiceProvider.GetRequiredService<IAwcPrerenderer>();
            while ((await port.RenderAsync(new MdTextFieldPrerenderRequest(), budget.Token)).Kind != AwcPrerenderResultKind.Host)
                await Task.Delay(20, budget.Token);
            await test(host.Services).WaitAsync(budget.Token);
            // Diagnostics are delivered asynchronously; expected rejections must
            // have their actual protocol outcome observed before the test ends.
            int MalformedCount() => logs.Messages.Count(message => message.Contains("Malformed", StringComparison.Ordinal));
            while (MalformedCount() < expectedMalformed) await Task.Delay(10, budget.Token);
            Assert.Equal(expectedMalformed, MalformedCount());
            Assert.DoesNotContain(logs.Messages, message => message.Contains("ended with Internal", StringComparison.Ordinal));
        }
        finally { await host.StopAsync(TestContext.Current.CancellationToken); }
    }

    private static async Task<string> Render<T>(IServiceProvider services, params (string Name, object? Value)[] parameters) where T : IComponent
    {
        await using var scope = services.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, scope.ServiceProvider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var root = await renderer.RenderComponentAsync<T>(ParameterView.FromDictionary(parameters.ToDictionary(p => p.Name, p => p.Value)));
            return root.ToHtmlString();
        });
    }

    private static RenderFragment Child<T>(params (string Name, object? Value)[] parameters) where T : IComponent => builder =>
    {
        builder.OpenComponent<T>(0);
        foreach (var (name, value) in parameters) builder.AddComponentParameter(1, name, value);
        builder.CloseComponent();
    };
    private static RenderFragment Siblings(params RenderFragment[] children) => builder =>
    {
        foreach (var child in children) builder.AddContent(0, child);
    };
    private sealed record Element(string Attributes, string Content);
    private static Element[] Elements(string html, string tag) => Regex.Matches(html,
        $"<{Regex.Escape(tag)}\\b(?<attrs>[^>]*)>(?<content>[\\s\\S]*?)</{Regex.Escape(tag)}>",
        RegexOptions.None, TimeSpan.FromSeconds(1)).Cast<Match>()
        .Select(match => new Element(match.Groups["attrs"].Value, match.Groups["content"].Value)).ToArray();
    private static bool HasAttribute(string attributes, string name) => Regex.IsMatch(attributes,
        $"(?:^|\\s){Regex.Escape(name)}(?:\\s|=|$)", RegexOptions.None, TimeSpan.FromSeconds(1));
    private static string? Attribute(string attributes, string name)
    {
        var match = Regex.Match(attributes, $"(?:^|\\s){Regex.Escape(name)}=\"([^\"]*)\"", RegexOptions.None, TimeSpan.FromSeconds(1));
        return match.Success ? WebUtility.HtmlDecode(match.Groups[1].Value) : null;
    }
    private static void AssertShadow(Element element) => Assert.Contains("<template shadowrootmode=\"open\"", element.Content);
    private sealed class Navigation : NavigationManager
    {
        public Navigation() => Initialize("https://example.test/app/", "https://example.test/app/reports?view=new");
    }
    private sealed class WorkerLog : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Messages { get; } = new();
        public ILogger CreateLogger(string categoryName) => this;
        public bool IsEnabled(LogLevel logLevel) => true;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => Messages.Enqueue(formatter(state, exception));
        public void Dispose() { }
    }
}
