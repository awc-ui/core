using System.Reflection;
using System.Text.Json;
using AngleSharp.Html.Parser;
using Awc.Blazor.Components;
using Awc.Blazor.Internal.Components;
using Awc.Blazor.Prerendering;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Awc.Blazor.Tests.Prerendering;

public sealed class CatalogPrerenderTests
{
    private static readonly Type[] CatalogRootTypes = [
        typeof(MdAvatar), typeof(MdBadge), typeof(MdButtonGroup), typeof(MdChip), typeof(MdDivider),
        typeof(MdFab), typeof(MdIconButton), typeof(MdLoadingIndicator), typeof(MdMeter), typeof(MdProgressIndicator),
        typeof(MdSkeleton), typeof(MdSplitButton), typeof(MdStatusDot), typeof(MdCard), typeof(MdAppBar),
        typeof(MdToolbar), typeof(MdTooltip), typeof(MdDialog), typeof(MdBottomSheet), typeof(MdSideSheet), typeof(MdSnackbar),
        typeof(MdAreaChart), typeof(MdBarChart), typeof(MdLineChart), typeof(MdPieChart), typeof(MdSparkline), typeof(MdOrganizationChart),
        typeof(MdNumberField<double?>), typeof(MdSlider<double>), typeof(MdRating<double>), typeof(MdColorPicker),
        typeof(MdDatePicker), typeof(MdTimePicker), typeof(MdOtpField), typeof(MdSwitch), typeof(MdSearch), typeof(MdAutocomplete), typeof(MdTransferList),
        typeof(MdAccordion), typeof(MdMultiSelect), typeof(MdStepper), typeof(MdSegmentedButtonSet), typeof(MdBreadcrumbs),
        typeof(MdList), typeof(MdNavigationBar), typeof(MdNavigationRail), typeof(MdFabMenu), typeof(MdMenu),
        typeof(MdTable), typeof(MdTableContainer), typeof(MdRadio), typeof(MdTabs)];

    public static TheoryData<Type> CatalogRoots => new(CatalogRootTypes);

    private sealed class Navigation : NavigationManager
    {
        public Navigation() => Initialize("https://example.test/", "https://example.test/catalog");
    }

    private static ServiceProvider Services(IAwcPrerenderer? port = null)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAwcBlazor();
        services.AddSingleton<NavigationManager, Navigation>();
        if (port is not null) services.Replace(ServiceDescriptor.Scoped<IAwcPrerenderer>(_ => port));
        return services.BuildServiceProvider();
    }

    private static async Task<string> Render(Type type, IServiceProvider services, params (string Name, object? Value)[] parameters)
    {
        await using var scope = services.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, scope.ServiceProvider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var root = await renderer.RenderComponentAsync(type, ParameterView.FromDictionary(parameters.ToDictionary(p => p.Name, p => p.Value)));
            return root.ToHtmlString();
        }).WaitAsync(TimeSpan.FromSeconds(10));
    }

    private static async Task<AwcCatalogPrerenderRequest> Snapshot<T>(params (string Name, object? Value)[] parameters) where T : IComponent
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        await using var services = Services(port);
        await Render(typeof(T), services, parameters);
        return Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests));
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
    private static JsonElement Entry(AwcCatalogPrerenderRequest request, string key) =>
        request.Snapshot.GetProperty("children").EnumerateArray().Single(child => child.GetProperty("key").GetString() == key).GetProperty("data");

    [Fact]
    public async Task NavigationCatalogUsesTrustedCurrentAndBaseUriOutsideConsumerAttributes()
    {
        var request = await Snapshot<MdNavigationBar>(("Density", -1),
            ("AdditionalAttributes", new Dictionary<string, object>
            {
                ["data-awc-navigation-location"] = "https://untrusted.test/wrong",
                ["data-awc-navigation-base"] = "https://untrusted.test/",
                ["navigation"] = "untrusted",
            }), ("ChildContent", Child<MdNavigationTab>(("Key", "catalog"), ("Label", "Catalog"), ("Href", "catalog"))));
        var presentation = request.Snapshot.GetProperty("presentation");
        var navigation = presentation.GetProperty("navigation");
        Assert.Equal(2, navigation.EnumerateObject().Count());
        Assert.Equal("https://example.test/catalog", navigation.GetProperty("currentUri").GetString());
        Assert.Equal("https://example.test/", navigation.GetProperty("baseUri").GetString());
        Assert.Equal(-1, presentation.GetProperty("properties").GetProperty("density").GetInt32());
        Assert.Equal("catalog", Entry(request, "catalog").GetProperty("href").GetString());
    }

    [Theory]
    [MemberData(nameof(CatalogRoots))]
    public async Task EveryExtendedRootReachesThePortAndRendersItsHost(Type type)
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(AwcPrerenderResult.Host($"<{request.Tag} data-projected=\"yes\"></{request.Tag}>")));
        await using var services = Services(port);
        var parameters = type == typeof(MdMenu) || type == typeof(MdFabMenu)
            ? new[] { ("Anchor", (object?)"trigger") }
            : type == typeof(MdTooltip) ? [("AnchorId", (object?)"trigger")] : [];
        var html = await Render(type, services, parameters);
        var request = Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests));
        Assert.Equal(["presentation", "value", "children"], request.Snapshot.EnumerateObject().Select(property => property.Name));
        Assert.Equal(JsonValueKind.Array, request.Snapshot.GetProperty("children").ValueKind);
        Assert.NotNull(new HtmlParser().ParseDocument(html).QuerySelector($"awc-shell > {request.Tag}[data-projected=yes]"));
    }

    [Fact]
    public void CatalogCoverageMatchesAllGeneratedShellTypesExceptTheFourBaselineRequests()
    {
        static Type Definition(Type type) => type.IsGenericType ? type.GetGenericTypeDefinition() : type;
        static string Name(Type type) => Definition(type).FullName!;
        var shells = typeof(MdComponentBase).Assembly.GetTypes().Where(type => type.IsPublic && !type.IsAbstract &&
            (typeof(MdComponentBase).IsAssignableFrom(type) ||
             type.BaseType is { IsGenericType: true } parent && parent.GetGenericTypeDefinition() == typeof(MdInputBase<>)))
            .Select(Name).Order(StringComparer.Ordinal).ToArray();
        Type[] baseline = [typeof(MdButton), typeof(MdTextField), typeof(MdCheckbox), typeof(MdSelect<string>)];
        Assert.Equal(56, shells.Length);
        Assert.Equal(52, CatalogRootTypes.Length);
        Assert.Equal(shells, CatalogRootTypes.Concat(baseline).Select(Name).Order(StringComparer.Ordinal));
        Assert.All(CatalogRootTypes, type => Assert.NotNull(type.GetMethod("CreateCatalogPrerenderRequest",
            BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.DeclaredOnly)));
    }

    [Fact]
    public async Task TheFourBaselineRequestsRemainUnchanged()
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        await using var services = Services(port);
        await Render(typeof(MdButton), services);
        await Render(typeof(MdTextField), services);
        await Render(typeof(MdCheckbox), services);
        await Render(typeof(MdSelect<string>), services);
        Assert.Collection(port.Requests,
            request => Assert.IsType<MdButtonPrerenderRequest>(request),
            request => Assert.IsType<MdTextFieldPrerenderRequest>(request),
            request => Assert.IsType<MdCheckboxPrerenderRequest>(request),
            request => Assert.IsType<MdSelectPrerenderRequest>(request));
    }

    [Fact]
    public void SnapshotOwnsItsJsonAndHasStructuralValueSafeEquality()
    {
        AwcCatalogPrerenderRequest request;
        using (var document = JsonDocument.Parse("{\"presentation\":{\"label\":\"secret\"},\"value\":1,\"children\":[]}"))
            request = new("awc-rating", document.RootElement);
        var same = new AwcCatalogPrerenderRequest(request.Tag, request.Snapshot);
        Assert.Equal(request, same);
        Assert.Equal(request.GetHashCode(), same.GetHashCode());
        Assert.Equal(1, request.Snapshot.GetProperty("value").GetInt32());
        Assert.DoesNotContain("secret", request.ToString());
    }

    [Fact]
    public async Task NestedTableIncludesCellControlsAndSiblingSlotsBeforeCallingPort()
    {
        var header = Child<MdTableHead>(("ChildContent", Child<MdTableRow>(("Key", "head"), ("ChildContent",
            Child<MdTableCell>(("Key", "name"), ("ChildContent", Child<MdTableSortLabel>(("Column", "name"), ("Label", "Project"))))))));
        var body = Child<MdTableBody>(("ChildContent", Child<MdTableRow>(("Key", "alpha"), ("Details", "Details"), ("Expanded", true),
            ("ChildContent", Child<MdTableCell>(("Key", "expand"), ("ChildContent", Child<MdTableExpandToggle>(("ButtonLabel", "Expand Alpha"))))))));
        var request = await Snapshot<MdTableContainer>(("ChildContent", Siblings(header, body)),
            ("Toolbar", Child<MdTableToolbar>(("Headline", "Projects"))),
            ("Pagination", Child<MdTablePagination>(("Count", 8), ("Value", new MdTablePageState(1, 2)))));
        Assert.Equal("name", Entry(request, "head").GetProperty("rows")[0].GetProperty("cells")[0].GetProperty("sort").GetProperty("column").GetString());
        var row = Entry(request, "body").GetProperty("rows")[0];
        Assert.Equal("alpha", row.GetProperty("key").GetString());
        Assert.True(row.GetProperty("expanded").GetBoolean());
        Assert.Equal("Expand Alpha", row.GetProperty("cells")[0].GetProperty("expand").GetProperty("buttonLabel").GetString());
        Assert.Equal("Projects", Entry(request, "toolbar").GetProperty("headline").GetString());
        Assert.Equal(1, Entry(request, "pagination").GetProperty("page").GetInt32());
    }

    [Fact]
    public async Task TableDataPrecedenceSkipsInvalidDeclarationsAndMatchesLiveProjection()
    {
        var data = new MdTableData { Body = [new("kept", [new("cell", "Retained")])] };
        RenderFragment invalid = _ => throw new InvalidOperationException("Declarations must not run when Data owns the table.");
        var request = await Snapshot<MdTable>(("Data", data), ("ChildContent", invalid));
        var actual = request.Snapshot.GetProperty("children").EnumerateArray().ToArray();
        var expected = TableSnapshot.Create(data, [], new("", MdTableSortDirection.None), MdTableSelectionMode.None);
        Assert.Equal(expected.Count, actual.Length);
        for (var index = 0; index < expected.Count; index++)
        {
            Assert.Equal(expected[index].Key, actual[index].GetProperty("key").GetString());
            Assert.True(JsonElement.DeepEquals(expected[index].Data, actual[index].GetProperty("data")));
        }
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public async Task TabsDataAndDeclarationsEmitCatalogHostsWithAndWithoutSeparatePanels(bool declarations, bool separatePanels)
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(
            AwcPrerenderResult.Host($"<{request.Tag} data-projected=\"tabs\"></{request.Tag}>")));
        await using var services = Services(port);
        var parameters = new List<(string, object?)> { ("ActiveTabIndex", 1) };
        if (declarations)
            parameters.Add(("ChildContent", Siblings(
                Child<MdTab>(("Key", "one"), ("Label", "First"), ("PanelText", "First body")),
                Child<MdTab>(("Key", "two"), ("Label", "Second"), ("PanelText", "Second body")))));
        else parameters.Add(("Tabs", new[] { new MdTabData("one", "First", "First body"), new MdTabData("two", "Second", "Second body") }));
        if (separatePanels)
            parameters.Add(("Panels", Child<MdTabPanels>(("ChildContent", Siblings(
                Child<MdTabPanel>(("Key", "two"), ("Text", "Second override")),
                Child<MdTabPanel>(("Key", "one"), ("Text", "First override")))))));
        var html = await Render(typeof(MdTabs), services, [.. parameters]);
        var request = Assert.IsType<AwcCatalogPrerenderRequest>(Assert.Single(port.Requests));
        Assert.Equal("awc-tabs", request.Tag);
        Assert.Equal(["one", "two"], request.Snapshot.GetProperty("children").EnumerateArray().Select(child => child.GetProperty("key").GetString()));
        Assert.Equal(separatePanels ? "First override" : "First body", Entry(request, "one").GetProperty("panelText").GetString());
        Assert.Equal(separatePanels ? "Second override" : "Second body", Entry(request, "two").GetProperty("panelText").GetString());
        Assert.Equal(1, request.Snapshot.GetProperty("value").GetInt32());
        Assert.NotNull(new HtmlParser().ParseDocument(html).QuerySelector("awc-shell > awc-tabs[data-projected=tabs]"));
    }

    [Fact]
    public async Task NestedMenuIncludesGrandchildrenOnFirstSnapshot()
    {
        var request = await Snapshot<MdMenu>(("Anchor", "trigger"), ("ChildContent",
            Child<MdMenuItemGroup>(("Key", "group"), ("Label", "Group"), ("ChildContent",
                Child<MdSubMenuItem>(("Key", "branch"), ("Headline", "Branch"), ("ChildContent",
                    Child<MdMenuItem>(("Key", "leaf"), ("Headline", "Leaf"))))))));
        var branch = Entry(request, "group").GetProperty("children")[0];
        Assert.Equal("branch", branch.GetProperty("key").GetString());
        var leaf = branch.GetProperty("data").GetProperty("children")[0];
        Assert.Equal("leaf", leaf.GetProperty("key").GetString());
        Assert.Equal("Leaf", leaf.GetProperty("data").GetProperty("attributes").GetProperty("headline").GetString());
    }

    [Fact]
    public async Task SelectionCompositesCaptureValuesAndCompleteChildren()
    {
        var accordion = await Snapshot<MdAccordion>(("Value", new[] { "second" }), ("ChildContent", Siblings(
            Child<MdAccordionItem>(("Key", "first"), ("Headline", "First")),
            Child<MdAccordionItem>(("Key", "second"), ("Headline", "Second"), ("ContentText", "Body")))));
        Assert.Equal("second", accordion.Snapshot.GetProperty("value")[0].GetString());
        Assert.Equal("Body", Entry(accordion, "second").GetProperty("contentText").GetString());
        var select = await Snapshot<MdMultiSelect>(("Value", new[] { "b" }), ("ChildContent", Siblings(
            Child<MdSelectOption>(("Value", "a"), ("Label", "A")), Child<MdSelectOption>(("Value", "b"), ("Label", "B")))));
        Assert.Equal("b", select.Snapshot.GetProperty("value")[0].GetString());
        Assert.Equal("B", Entry(select, "b").GetProperty("label").GetString());
        var stepper = await Snapshot<MdStepper>(("Value", "one"), ("ChildContent", Child<MdStep>(("Key", "one"), ("Label", "Step"), ("ContentText", "Step body"))));
        Assert.Equal("one", stepper.Snapshot.GetProperty("value").GetString());
        Assert.Equal("Step body", Entry(stepper, "one").GetProperty("contentText").GetString());
        var segments = await Snapshot<MdSegmentedButtonSet>(("Value", new[] { "one" }), ("ChildContent", Child<MdSegmentedButton>(("Value", "one"), ("Label", "Segment"))));
        Assert.Equal("one", segments.Snapshot.GetProperty("value")[0].GetString());
        Assert.Equal("Segment", Entry(segments, "one").GetProperty("label").GetString());
    }

    [Fact]
    public async Task BoundValuesUseTheLiveWireTypesAndNormalizationBeforeFirstDisplay()
    {
        var number = await Snapshot<MdNumberField<double?>>(("Value", (double?)42.125));
        Assert.Equal(42.125, number.Snapshot.GetProperty("value").GetDouble());
        var empty = await Snapshot<MdNumberField<double?>>();
        Assert.Equal(JsonValueKind.Null, empty.Snapshot.GetProperty("value").ValueKind);
        var slider = await Snapshot<MdSlider<double>>(("Value", 42.125), ("Step", 0.125));
        Assert.Equal(42.125, slider.Snapshot.GetProperty("value").GetDouble());
        var color = await Snapshot<MdColorPicker>(("Value", "#abcdefFF"));
        Assert.Equal("#ABCDEF", color.Snapshot.GetProperty("value").GetString());
        var date = await Snapshot<MdDatePicker>(("Value", "2024-02-29"));
        Assert.Equal("2024-02-29", date.Snapshot.GetProperty("value").GetString());
        var time = await Snapshot<MdTimePicker>(("Value", "09:05"));
        Assert.Equal("09:05", time.Snapshot.GetProperty("value").GetString());
        var toggle = await Snapshot<MdSwitch>(("Value", true));
        Assert.True(toggle.Snapshot.GetProperty("value").GetBoolean());
        var otp = await Snapshot<MdOtpField>(("Value", "001234"));
        Assert.Equal("001234", otp.Snapshot.GetProperty("value").GetString());
    }

    [Fact]
    public async Task OpenOverlayStateIsPreparedBeforeOnParametersSet()
    {
        var dialog = await Snapshot<MdDialog>(("Open", true), ("Text", "Initial body"), ("BlockUserClose", true));
        var state = Entry(dialog, "overlay-state");
        Assert.True(state.GetProperty("open").GetBoolean());
        Assert.True(state.GetProperty("blockUserClose").GetBoolean());
        Assert.Equal("Initial body", state.GetProperty("text").GetString());
        var sheet = await Snapshot<MdSideSheet>(("Open", true));
        Assert.True(Entry(sheet, "overlay-state").GetProperty("open").GetBoolean());
    }

    [Fact]
    public async Task InvalidInitialValuesAndDuplicateNestedKeysFailBeforeThePort()
    {
        var port = new CapturingPrerenderer(AwcPrerenderResult.Placeholder(""));
        await using var services = Services(port);
        await Assert.ThrowsAsync<ArgumentException>(() => Render(typeof(MdColorPicker), services, ("Value", "not-a-color")));
        await Assert.ThrowsAsync<InvalidOperationException>(() => Render(typeof(MdMenu), services,
            ("Anchor", "trigger"), ("ChildContent", Siblings(
                Child<MdMenuItem>(("Key", "duplicate"), ("Headline", "First")),
                Child<MdSubMenuItem>(("Key", "branch"), ("Headline", "Branch"), ("ChildContent",
                    Child<MdMenuItem>(("Key", "duplicate"), ("Headline", "Second"))))))));
        Assert.Empty(port.Requests);
    }

    [Fact]
    public async Task RadioGroupCollectsEveryMemberBeforeRenderingWithTheSharedNameAndSelection()
    {
        var port = new CapturingPrerenderer(request => ValueTask.FromResult(AwcPrerenderResult.Host("<awc-radio></awc-radio>")));
        await using var services = Services(port);
        var html = await Render(typeof(MdRadioGroup), services, ("Name", "choice"), ("Value", "two"),
            ("AdditionalAttributes", new Dictionary<string, object> { ["aria-label"] = "Choices" }), ("ChildContent", Siblings(
            Child<MdRadio>(("Key", "one"), ("Label", "One")), Child<MdRadio>(("Key", "two"), ("Label", "Two")))));
        Assert.Equal(2, port.Requests.Count);
        Assert.All(port.Requests, captured =>
        {
            var request = Assert.IsType<AwcCatalogPrerenderRequest>(captured);
            Assert.Equal("awc-radio", request.Tag);
            Assert.Equal("choice", request.Snapshot.GetProperty("presentation").GetProperty("name").GetString());
            Assert.Equal("two", request.Snapshot.GetProperty("presentation").GetProperty("selected").GetString());
        });
        var group = Assert.Single(new HtmlParser().ParseDocument(html).QuerySelectorAll("[role=radiogroup]"));
        Assert.Equal("choice", group.GetAttribute("data-awc-radio-group-name"));
        Assert.Equal("Choices", group.GetAttribute("aria-label"));
        Assert.True(Guid.TryParseExact(group.GetAttribute("data-awc-radio-group-id"), "N", out _));
        Assert.Equal(2, group.QuerySelectorAll(":scope > awc-radio").Length);
        var shell = group.ParentElement!;
        Assert.Equal("awc-shell", shell.LocalName);
        Assert.Equal("div", shell.GetAttribute("data-awc-kind"));
        Assert.Equal(shell.GetAttribute("data-awc-id"), group.GetAttribute("data-awc-radio-group-id"));
        Assert.Equal("awc-catalog", group.GetAttribute("inert"));
        Assert.True(group.HasAttribute("data-awc-catalog-pending"));
        Assert.Single(shell.QuerySelectorAll(":scope > [data-awc-catalog-status][role=status]"));
    }

    [Theory]
    [InlineData("browser")]
    [InlineData("failure")]
    [InlineData("throws")]
    public async Task CatalogFallbackIsVisibleAndCarriesTheRecoverableStartupMarkers(string mode)
    {
        IAwcPrerenderer? port = mode switch
        {
            "failure" => new CapturingPrerenderer(AwcPrerenderResult.Failure(AwcPrerenderResultKind.Internal)),
            "throws" => new CapturingPrerenderer(_ => throw new InvalidOperationException("Node unavailable")),
            _ => null,
        };
        await using var services = Services(port);
        var html = await Render(typeof(MdAvatar), services);
        var document = new HtmlParser().ParseDocument(html);
        Assert.NotNull(document.QuerySelector("awc-shell > awc-avatar[data-awc-catalog-pending][data-awc-catalog-unrendered][inert=awc-catalog]"));
        var status = document.QuerySelector("awc-shell > [data-awc-catalog-status][role=status]");
        Assert.NotNull(status);
        Assert.Equal(new AwcBlazorOptions().Strings.Slow, status.TextContent);
    }
}
