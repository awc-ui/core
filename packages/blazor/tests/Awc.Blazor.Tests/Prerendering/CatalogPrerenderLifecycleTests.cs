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

public sealed class CatalogPrerenderLifecycleTests
{
    private static readonly TimeSpan Deadline = TimeSpan.FromSeconds(10);
    private static TaskCompletionSource Signal() => new(TaskCreationOptions.RunContinuationsAsynchronously);
    private static TaskCompletionSource<AwcPrerenderResult> Result() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    private static ServiceProvider Services(IAwcPrerenderer port)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor();
        services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        return services.BuildServiceProvider();
    }

    private static AwcPrerenderResult Echo(AwcPrerenderRequest request) => AwcPrerenderResult.Host(
        $"<{request.Tag}><output>{WebUtility.HtmlEncode(((AwcCatalogPrerenderRequest)request).Snapshot.GetRawText())}</output></{request.Tag}>");

    private static JsonElement RenderedSnapshot(string html, string tag) => JsonDocument.Parse(
        new HtmlParser().ParseDocument(html).QuerySelector($"{tag} > output")!.TextContent).RootElement.Clone();

    private static RenderFragment Child<T>(params (string Name, object? Value)[] parameters) where T : IComponent => builder =>
    {
        builder.OpenComponent<T>(0);
        var identity = parameters.FirstOrDefault(parameter => parameter.Name == "Key" ||
            typeof(T) == typeof(MdSelectOption) && parameter.Name == "Value").Value;
        if (identity is not null) builder.SetKey(identity);
        foreach (var (name, value) in parameters) builder.AddComponentParameter(1, name, value);
        builder.CloseComponent();
    };

    private static RenderFragment Siblings(params RenderFragment[] children) => builder =>
    {
        foreach (var child in children) builder.AddContent(0, child);
    };

    public sealed class AsyncParent : ComponentBase
    {
        [Parameter] public RenderFragment<bool> Content { get; set; } = default!;
        [Parameter] public Task? Advance { get; set; }
        private bool _ready;
        protected override async Task OnInitializedAsync()
        {
            if (Advance is { } advance) await advance;
            else await Task.Delay(20);
            _ready = true;
        }
        protected override void BuildRenderTree(RenderTreeBuilder builder) => builder.AddContent(0, Content(_ready));
    }

    private static Task<string> RenderParent(IServiceProvider services, RenderFragment<bool> content, Task? advance = null) =>
        StaticRender.HtmlAsync<AsyncParent>(services, new Dictionary<string, object?>
        {
            [nameof(AsyncParent.Content)] = content,
            [nameof(AsyncParent.Advance)] = advance,
        }).WaitAsync(Deadline, TestContext.Current.CancellationToken);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task AsyncParentUsesTheFinalParameterForBothManagedBases(bool input)
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(Echo(request)));
        await using var services = Services(port);
        var html = await RenderParent(services, ready => input
            ? Child<MdSwitch>(("Value", ready)) : Child<MdBadge>(("Value", ready ? "42" : "loading")));
        var tag = input ? "awc-switch" : "awc-badge";
        var final = RenderedSnapshot(html, tag);
        if (input) Assert.True(final.GetProperty("value").GetBoolean());
        else Assert.Equal("42", final.GetProperty("presentation").GetProperty("properties").GetProperty("value").GetString());
        Assert.Equal(2, port.Requests.Count);
        Assert.True(JsonElement.DeepEquals(((AwcCatalogPrerenderRequest)port.Requests[^1]).Snapshot, final));
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public async Task OlderProviderCompletionOrFailureCannotReplaceTheLatestSnapshot(bool input, bool failOld)
    {
        var advance = Signal();
        var initialStarted = Signal();
        var latestStarted = Signal();
        var initial = Result();
        var latest = Result();
        var port = new CapturingPrerenderer(request =>
        {
            var snapshot = ((AwcCatalogPrerenderRequest)request).Snapshot;
            var isLatest = input ? snapshot.GetProperty("value").GetBoolean() :
                snapshot.GetProperty("presentation").GetProperty("properties").GetProperty("value").GetString() == "42";
            (isLatest ? latestStarted : initialStarted).TrySetResult();
            return new((isLatest ? latest : initial).Task);
        });
        await using var services = Services(port);
        var rendering = RenderParent(services, ready => input
            ? Child<MdSwitch>(("Value", ready)) : Child<MdBadge>(("Value", ready ? "42" : "loading")), advance.Task);
        await initialStarted.Task.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        advance.SetResult();
        await latestStarted.Task.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        latest.SetResult(Echo(port.Requests[^1]));
        Assert.False(rendering.IsCompleted); // HtmlRenderer still owns the older pending lifecycle task.
        if (failOld) initial.SetException(new InvalidOperationException("old response"));
        else initial.SetResult(Echo(port.Requests[0]));
        var html = await rendering;
        Assert.Equal(2, port.Requests.Count); // Equal overlapping refreshes share the pending request.
        Assert.True(JsonElement.DeepEquals(((AwcCatalogPrerenderRequest)port.Requests[^1]).Snapshot,
            RenderedSnapshot(html, input ? "awc-switch" : "awc-badge")));
        Assert.DoesNotContain("data-awc-catalog-unrendered", html);
    }

    [Theory]
    [InlineData("multi")]
    [InlineData("table")]
    [InlineData("tabs")]
    [InlineData("menu")]
    public async Task AsyncParentRefreshesCompleteNestedDeclarations(string family)
    {
        RenderFragment Content(bool ready)
        {
            var key = ready ? "new" : "old";
            if (family == "multi")
            {
                var changed = Child<MdSelectOption>(("Value", key), ("Label", ready ? "New option" : "Old option"));
                var retained = Child<MdSelectOption>(("Value", "retained"), ("Label", ready ? "Updated option" : "Initial option"));
                return Child<MdMultiSelect>(("Value", new[] { key }),
                    ("ChildContent", ready ? Siblings(retained, changed) : Siblings(changed, retained)));
            }
            if (family == "table")
            {
                var control = Child<MdTableExpandToggle>(("ButtonLabel", ready ? "New disclosure" : "Old disclosure"));
                var cell = Child<MdTableCell>(("Key", "cell"), ("Text", ready ? "New cell" : "Old cell"), ("ChildContent", control));
                var row = Child<MdTableRow>(("Key", key), ("Details", "Details"), ("ChildContent", cell));
                var body = Child<MdTableBody>(("ChildContent", row));
                return Child<MdTableContainer>(("ChildContent", body),
                    ("Toolbar", Child<MdTableToolbar>(("Headline", ready ? "New toolbar" : "Old toolbar"))),
                    ("Pagination", Child<MdTablePagination>(("Count", ready ? 20 : 10), ("Value", new MdTablePageState(0, 5)))));
            }
            if (family == "tabs")
            {
                var tab = Child<MdTab>(("Key", key), ("Label", ready ? "New tab" : "Old tab"));
                var panel = Child<MdTabPanel>(("Key", key), ("Text", ready ? "New panel" : "Old panel"));
                return Child<MdTabs>(("ChildContent", tab), ("Panels", Child<MdTabPanels>(("ChildContent", panel))));
            }
            var leaf = Child<MdMenuItem>(("Key", key), ("Headline", ready ? "New item" : "Old item"));
            var branch = Child<MdSubMenuItem>(("Key", "branch"), ("Headline", "Branch"), ("ChildContent", leaf));
            var group = Child<MdMenuItemGroup>(("Key", "group"), ("ChildContent", branch));
            return Child<MdMenu>(("Anchor", "trigger"), ("ChildContent", group));
        }
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(Echo(request)));
        await using var services = Services(port);
        var html = await RenderParent(services, Content);
        var request = Assert.IsType<AwcCatalogPrerenderRequest>(port.Requests[^1]);
        var final = RenderedSnapshot(html, request.Tag);
        Assert.True(JsonElement.DeepEquals(request.Snapshot, final));
        var json = final.GetRawText();
        Assert.Contains("new", json);
        Assert.DoesNotContain("Old", json);
        Assert.DoesNotContain("\"old\"", json);
        Assert.Contains(family switch { "multi" => "Updated option", "table" => "New disclosure", "tabs" => "New panel", _ => "New item" }, json);
        if (family == "table") Assert.Contains("New toolbar", json);
        if (family == "multi") Assert.Equal(new[] { "retained", "new" },
            final.GetProperty("children").EnumerateArray().Select(child => child.GetProperty("key").GetString()));
    }

    [Fact]
    public async Task AsyncRegistrationOnlyUpdateIsIncludedInRendererQuiescence()
    {
        var advance = Signal();
        var latestStarted = Signal();
        var latest = Result();
        var port = new CapturingPrerenderer(request =>
        {
            if (((AwcCatalogPrerenderRequest)request).Snapshot.GetRawText().Contains("New option", StringComparison.Ordinal))
            {
                latestStarted.TrySetResult();
                return new(latest.Task);
            }
            advance.TrySetResult();
            return ValueTask.FromResult(Echo(request));
        });
        await using var services = Services(port);
        var rendering = StaticRender.HtmlAsync<MdMultiSelect>(services, new Dictionary<string, object?>
        {
            ["ChildContent"] = Child<AsyncParent>(("Advance", advance.Task), ("Content", (RenderFragment<bool>)(ready =>
                Child<MdSelectOption>(("Value", ready ? "new" : "old"), ("Label", ready ? "New option" : "Old option"))))),
        });
        await latestStarted.Task.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        Assert.False(rendering.IsCompleted);
        latest.SetResult(Echo(port.Requests[^1]));
        var html = await rendering.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        var final = RenderedSnapshot(html, "awc-multi-select");
        Assert.Contains("New option", final.GetRawText());
        Assert.DoesNotContain("Old option", final.GetRawText());
    }

    [Fact]
    public async Task RadioGroupRefreshesSelectionAndMembersWithoutChangingItsContainerContract()
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(Echo(request)));
        await using var services = Services(port);
        var html = await RenderParent(services, ready => Child<MdRadioGroup>(("Name", "group"), ("Value", ready ? "new" : "old"),
            ("ChildContent", Child<MdRadio>(("Key", ready ? "new" : "old"), ("SubmissionValue", ready ? "New radio" : "Old radio")))));
        var document = new HtmlParser().ParseDocument(html);
        Assert.NotNull(document.QuerySelector("awc-shell[data-awc-kind=div] > div[role=radiogroup] > awc-radio"));
        var final = RenderedSnapshot(html, "awc-radio");
        Assert.True(JsonElement.DeepEquals(((AwcCatalogPrerenderRequest)port.Requests[^1]).Snapshot, final));
        Assert.Contains("New radio", final.GetRawText());
        Assert.DoesNotContain("Old radio", final.GetRawText());
    }
    [Fact]
    public async Task RadioGroupIgnoresAnOlderMemberBatchFinishingAfterTheNewSelection()
    {
        var advance = Signal();
        var initialStarted = Signal();
        var latestFinished = Signal();
        var initial = Result();
        var port = new CapturingPrerenderer(request =>
        {
            var snapshot = ((AwcCatalogPrerenderRequest)request).Snapshot;
            var selected = snapshot.GetProperty("presentation").GetProperty("selected").GetString();
            var key = snapshot.GetProperty("children")[0].GetProperty("key").GetString();
            if (selected == "one" && key == "one")
            {
                initialStarted.TrySetResult();
                return new(initial.Task);
            }
            if (selected == "two" && key == "two") latestFinished.TrySetResult();
            return ValueTask.FromResult(Echo(request));
        });
        await using var services = Services(port);
        var rendering = RenderParent(services, ready => Child<MdRadioGroup>(("Name", "group"), ("Value", ready ? "two" : "one"),
            ("ChildContent", Siblings(Child<MdRadio>(("Key", "one")), Child<MdRadio>(("Key", "two"))))), advance.Task);
        await initialStarted.Task.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        advance.SetResult();
        await latestFinished.Task.WaitAsync(Deadline, TestContext.Current.CancellationToken);
        initial.SetResult(Echo(port.Requests[0]));
        var html = await rendering;
        var snapshots = new HtmlParser().ParseDocument(html).QuerySelectorAll("awc-radio > output")
            .Select(node => JsonDocument.Parse(node.TextContent).RootElement.Clone()).ToArray();
        Assert.Equal(2, snapshots.Length);
        Assert.All(snapshots, snapshot => Assert.Equal("two", snapshot.GetProperty("presentation").GetProperty("selected").GetString()));
        Assert.Equal(new[] { "one", "two" }, snapshots.Select(snapshot => snapshot.GetProperty("children")[0].GetProperty("key").GetString()));
        Assert.Equal(4, port.Requests.Count);
    }

}
