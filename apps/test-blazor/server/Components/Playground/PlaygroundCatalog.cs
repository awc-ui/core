using System.Reflection;
using Awc.Blazor.Components;

namespace Awc.Blazor.Prototype.Components.Playground;

public sealed record PlaygroundEntry(string Tag, string Path, string DisplayName, string Snippet, string Kind);
public sealed record PlaygroundUnsupported(string Tag, string Reason);

public static class PlaygroundCatalog
{
    public static string Version { get; } = typeof(MdButton).Assembly
        .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0]
        ?? typeof(MdButton).Assembly.GetName().Version!.ToString();

    public static IReadOnlyList<PlaygroundUnsupported> Unsupported { get; } = [
        new("md-ripple", "Internal Core effect; not a public Razor component."),
        new("md-chart-series", "Newer native catalog declaration; this Blazor version uses typed chart series data."),
        new("md-pie-slice", "Newer native catalog declaration; this Blazor version uses MdPieDatum data."),
        new("md-sparkline-point", "Newer native catalog declaration; this Blazor version uses a numeric data sequence.")
    ];

    public static IReadOnlyList<PlaygroundEntry> Components { get; } = Build();
    public static PlaygroundEntry? Find(string tag) => Components.FirstOrDefault(entry => entry.Tag == tag);
    public static string Family(string tag) => tag switch
    {
        "md-text-field" => "Inputs",
        "md-checkbox" => "Inputs",
        "md-switch" => "Inputs",
        "md-select" or "md-select-option" => "Inputs",
        "md-multi-select" => "Inputs",
        "md-autocomplete" => "Inputs",
        "md-search" => "Inputs",
        "md-number-field" => "Inputs",
        "md-slider" => "Inputs",
        "md-rating" => "Inputs",
        "md-radio" => "Inputs",
        "md-otp-field" => "Inputs",
        "md-date-picker" => "Inputs",
        "md-time-picker" => "Inputs",
        "md-color-picker" => "Inputs",
        "md-transfer-list" => "Inputs",
        "md-button" => "Actions",
        "md-icon-button" => "Actions",
        "md-fab" => "Actions",
        "md-split-button" => "Actions",
        "md-chip" => "Actions",
        "md-card" => "Actions",
        "md-app-bar" => "Actions",
        "md-button-group" => "Actions",
        "md-toolbar" => "Actions",
        "md-menu" or "md-menu-item" or "md-menu-item-group" or "md-sub-menu-item" => "Actions",
        "md-fab-menu" or "md-fab-menu-item" => "Actions",
        "md-dialog" => "Overlays",
        "md-bottom-sheet" => "Overlays",
        "md-side-sheet" => "Overlays",
        "md-snackbar" => "Overlays",
        "md-tooltip" => "Overlays",
        "md-segmented-button-set" or "md-segmented-button" => "Navigation",
        "md-tabs" or "md-tab" or "md-tab-panels" or "md-tab-panel" => "Navigation",
        "md-navigation-bar" or "md-navigation-tab" => "Navigation",
        "md-navigation-rail" or "md-navigation-rail-tab" => "Navigation",
        "md-breadcrumbs" or "md-breadcrumb-item" => "Navigation",
        "md-stepper" or "md-step" => "Navigation",
        "md-accordion" or "md-accordion-item" => "Content",
        "md-list" or "md-list-item" => "Content",
        "md-avatar" => "Content",
        "md-badge" => "Content",
        "md-divider" => "Content",
        "md-meter" => "Content",
        "md-status-dot" => "Content",
        "md-skeleton" => "Content",
        "md-progress-indicator" => "Content",
        "md-loading-indicator" => "Content",
        "md-sparkline" => "Data",
        "md-area-chart" => "Data",
        "md-bar-chart" => "Data",
        "md-line-chart" => "Data",
        "md-pie-chart" => "Data",
        "md-organization-chart" => "Data",
        "md-table" or "md-table-container" or "md-table-head" or "md-table-body" or "md-table-foot" or "md-table-row" or "md-table-cell" or "md-table-toolbar" or "md-table-sort-label" or "md-table-expand-toggle" or "md-table-pagination" => "Table",
        _ => ""
    };

    private static PlaygroundEntry[] Build()
    {
        var entries = new List<PlaygroundEntry>();
        const string snippet0 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdTextField Label="Project name" @bind-Value="_name" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_name)</output>

            @code {
                private string _name = "Aurora";
            }
            """;
        entries.Add(new("md-text-field", "/playground/md-text-field", "Text Field", snippet0, "component"));
        const string snippet1 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdCheckbox Label="Receive updates" @bind-Value="_checked" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_checked)</output>

            @code {
                private bool _checked = true;
            }
            """;
        entries.Add(new("md-checkbox", "/playground/md-checkbox", "Checkbox", snippet1, "component"));
        const string snippet2 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSwitch aria-label="Notifications" @bind-Value="_enabled" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_enabled)</output>

            @code {
                private bool _enabled = true;
            }
            """;
        entries.Add(new("md-switch", "/playground/md-switch", "Switch", snippet2, "component"));
        const string snippet3 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSelect TValue="string" Label="Region" @bind-Value="_region">
                <MdSelectOption Value="west" Label="West" />
                <MdSelectOption Value="east" Label="East" />
            </MdSelect>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_region)</output>

            @code {
                private string _region = "west";
            }
            """;
        entries.Add(new("md-select", "/playground/md-select", "Select", snippet3, "component"));
        entries.Add(new("md-select-option", "/playground/md-select-option", "Select Option", snippet3, "contextual"));
        const string snippet4 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdMultiSelect Label="Skills" @bind-Value="_skills">
                <MdSelectOption Value="design" Label="Design" />
                <MdSelectOption Value="code" Label="Code" />
            </MdMultiSelect>
            <output data-testid="managed-value" aria-live="polite">C# model: @(string.Join(", ", _skills))</output>

            @code {
                private string[] _skills = ["design"];
            }
            """;
        entries.Add(new("md-multi-select", "/playground/md-multi-select", "Multi Select", snippet4, "component"));
        const string snippet5 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAutocomplete Label="City" Options="_cities" @bind-Value="_city" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_city)</output>

            @code {
                private string _city = "bos";
                private readonly MdSelectOptionData<string>[] _cities = [new("bos") { Label = "Boston" }, new("sea") { Label = "Seattle" }];
            }
            """;
        entries.Add(new("md-autocomplete", "/playground/md-autocomplete", "Autocomplete", snippet5, "component"));
        const string snippet6 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSearch InputAriaLabel="Search projects" Debounce="100" @bind-Value="_query" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_query)</output>

            @code {
                private string _query = "";
            }
            """;
        entries.Add(new("md-search", "/playground/md-search", "Search", snippet6, "component"));
        const string snippet7 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdNumberField TValue="double?" Label="Weight" Locale="en-US" @bind-Value="_weight" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_weight)</output>

            @code {
                private double? _weight = 1.5;
            }
            """;
        entries.Add(new("md-number-field", "/playground/md-number-field", "Number Field", snippet7, "component"));
        const string snippet8 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSlider TValue="double" AriaLabel="Volume" @bind-Value="_volume" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_volume)</output>

            @code {
                private double _volume = 35;
            }
            """;
        entries.Add(new("md-slider", "/playground/md-slider", "Slider", snippet8, "component"));
        const string snippet9 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdRating TValue="double" RatingLabel="Rate this example" @bind-Value="_rating" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_rating)</output>

            @code {
                private double _rating = 3;
            }
            """;
        entries.Add(new("md-rating", "/playground/md-rating", "Rating", snippet9, "component"));
        const string snippet10 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdRadioGroup Name="delivery" @bind-Value="_delivery" aria-label="Delivery speed">
                <MdRadio Key="standard" SubmissionValue="standard" aria-label="Standard delivery" />
                <MdRadio Key="express" SubmissionValue="express" aria-label="Express delivery" />
            </MdRadioGroup>
            <p class="example-hint">Standard / Express</p>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_delivery)</output>

            @code {
                private string? _delivery = "standard";
            }
            """;
        entries.Add(new("md-radio", "/playground/md-radio", "Radio", snippet10, "component"));
        const string snippet11 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdOtpField Label="Verification code" Length="4" @bind-Value="_otp" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_otp)</output>

            @code {
                private string _otp = "";
            }
            """;
        entries.Add(new("md-otp-field", "/playground/md-otp-field", "Otp Field", snippet11, "component"));
        const string snippet12 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdDatePicker Label="Delivery date" Locale="en-US" @bind-Value="_date" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_date)</output>

            @code {
                private string _date = "2026-12-04";
            }
            """;
        entries.Add(new("md-date-picker", "/playground/md-date-picker", "Date Picker", snippet12, "component"));
        const string snippet13 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdTimePicker Label="Delivery time" @bind-Value="_time" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_time)</output>

            @code {
                private string _time = "09:30";
            }
            """;
        entries.Add(new("md-time-picker", "/playground/md-time-picker", "Time Picker", snippet13, "component"));
        const string snippet14 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdColorPicker AriaLabel="Accent color" @bind-Value="_color" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_color)</output>

            @code {
                private string _color = "#6750A4";
            }
            """;
        entries.Add(new("md-color-picker", "/playground/md-color-picker", "Color Picker", snippet14, "component"));
        const string snippet15 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdTransferList Items="_people" SourceTitle="Available" TargetTitle="Assigned" Searchable="false" @bind-Value="_assigned" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(string.Join(", ", _assigned))</output>

            @code {
                private string[] _assigned = ["ada"];
                private readonly MdTransferListItem[] _people = [new("ada", "Ada"), new("grace", "Grace"), new("alan", "Alan")];
            }
            """;
        entries.Add(new("md-transfer-list", "/playground/md-transfer-list", "Transfer List", snippet15, "component"));
        const string snippet16 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton Text="Save project" OnClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-button", "/playground/md-button", "Button", snippet16, "component"));
        const string snippet17 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdIconButton Icon="favorite" aria-label="Favorite project" OnMdClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-icon-button", "/playground/md-icon-button", "Icon Button", snippet17, "component"));
        const string snippet18 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdFab Label="Create project" Icon="add" OnMdClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-fab", "/playground/md-fab", "Fab", snippet18, "component"));
        const string snippet19 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSplitButton Label="Save project" OnMdLeadingClick="Record" OnMdTrailingClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-split-button", "/playground/md-split-button", "Split Button", snippet19, "component"));
        const string snippet20 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdChip Label="Design" Icon="palette" OnMdClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-chip", "/playground/md-chip", "Chip", snippet20, "component"));
        const string snippet21 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdCard Content="Open the Aurora collection" Interactive="true" OnMdClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-card", "/playground/md-card", "Card", snippet21, "component"));
        const string snippet22 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAppBar Headline="Aurora" LeadingIcon="menu" LeadingIconLabel="Open navigation" OnMdLeadingClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-app-bar", "/playground/md-app-bar", "App Bar", snippet22, "component"));
        const string snippet23 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButtonGroup Items="_actionsList" OnMdSelectionChange="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private readonly MdButtonGroupItem[] _actionsList = [new("day", "Day"), new("week", "Week"), new("month", "Month")];
            }
            """;
        entries.Add(new("md-button-group", "/playground/md-button-group", "Button Group", snippet23, "component"));
        const string snippet24 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdToolbar Items="_tools" AriaLabel="Editing tools" OnAction="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private readonly MdButtonGroupItem[] _tools = [new("undo", "Undo") { Icon = "undo" }, new("redo", "Redo") { Icon = "redo" }];
            }
            """;
        entries.Add(new("md-toolbar", "/playground/md-toolbar", "Toolbar", snippet24, "component"));
        const string snippet25 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton id="preview-menu-anchor" Text="Project actions" />
            <MdMenu Anchor="preview-menu-anchor">
                <MdMenuItemGroup Key="project" Label="Project">
                    <MdMenuItem Key="open" Headline="Open project" OnMdClick="Record" />
                    <MdSubMenuItem Key="share" Headline="Share">
                        <MdMenuItem Key="link" Headline="Copy link" OnMdClick="Record" />
                    </MdSubMenuItem>
                </MdMenuItemGroup>
            </MdMenu>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-menu", "/playground/md-menu", "Menu", snippet25, "component"));
        entries.Add(new("md-menu-item", "/playground/md-menu-item", "Menu Item", snippet25, "contextual"));
        entries.Add(new("md-menu-item-group", "/playground/md-menu-item-group", "Menu Item Group", snippet25, "contextual"));
        entries.Add(new("md-sub-menu-item", "/playground/md-sub-menu-item", "Sub Menu Item", snippet25, "contextual"));
        const string snippet26 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <div class="example-fab-menu">
                <MdFab id="preview-fab-anchor" Label="Quick actions" Icon="add" />
                <MdFabMenu Anchor="preview-fab-anchor" MenuLabel="Quick actions">
                    <MdFabMenuItem Key="edit" Label="Edit" Icon="edit" OnMdClick="Record" />
                    <MdFabMenuItem Key="share" Label="Share" Icon="share" OnMdClick="Record" />
                </MdFabMenu>
            </div>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-fab-menu", "/playground/md-fab-menu", "Fab Menu", snippet26, "component"));
        entries.Add(new("md-fab-menu-item", "/playground/md-fab-menu-item", "Fab Menu Item", snippet26, "contextual"));
        const string snippet27 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton Text="Open preview" OnClick="() => _open = true" />
            <MdDialog @bind-Open="_open" Headline="Project details" Text="This preview is controlled by C#."
                BodyActionLabel="Confirm" OnBodyAction="Confirm" />
            <output data-testid="managed-value" aria-live="polite">C# model: @((_open ? "open" : "closed") + "; confirmed: " + _confirmed)</output>

            @code {
                private bool _open;
                private int _confirmed;
                private void Confirm() { _confirmed++; _open = false; }
            }
            """;
        entries.Add(new("md-dialog", "/playground/md-dialog", "Dialog", snippet27, "component"));
        const string snippet28 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton Text="Open preview" OnClick="() => _open = true" />
            <MdBottomSheet @bind-Open="_open" Headline="Project details" Text="This preview is controlled by C#."
                BodyActionLabel="Confirm" OnBodyAction="Confirm" Closeable="true" />
            <output data-testid="managed-value" aria-live="polite">C# model: @((_open ? "open" : "closed") + "; confirmed: " + _confirmed)</output>

            @code {
                private bool _open;
                private int _confirmed;
                private void Confirm() { _confirmed++; _open = false; }
            }
            """;
        entries.Add(new("md-bottom-sheet", "/playground/md-bottom-sheet", "Bottom Sheet", snippet28, "component"));
        const string snippet29 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton Text="Open preview" OnClick="() => _open = true" />
            <MdSideSheet @bind-Open="_open" Headline="Project details" Text="This preview is controlled by C#."
                BodyActionLabel="Confirm" OnBodyAction="Confirm" Variant="MdSideSheetVariant.Modal" />
            <output data-testid="managed-value" aria-live="polite">C# model: @((_open ? "open" : "closed") + "; confirmed: " + _confirmed)</output>

            @code {
                private bool _open;
                private int _confirmed;
                private void Confirm() { _confirmed++; _open = false; }
            }
            """;
        entries.Add(new("md-side-sheet", "/playground/md-side-sheet", "Side Sheet", snippet29, "component"));
        const string snippet30 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton Text="Show notification" OnClick="ShowNotice" />
            <MdSnackbar @ref="_notice" Message="Project saved" Action="Undo" AutoHide="false" OnMdAction="Undo" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private MdSnackbar? _notice;
                private Task ShowNotice() => _notice!.ShowAsync();
                private async Task Undo() { Record(); await _notice!.HideAsync(MdSnackbarCloseReason.Action); }
            }
            """;
        entries.Add(new("md-snackbar", "/playground/md-snackbar", "Snackbar", snippet30, "component"));
        const string snippet31 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton id="preview-tooltip-anchor" Text="Hover or focus me" />
            <MdTooltip AnchorId="preview-tooltip-anchor" Text="Save this project" />
            """;
        entries.Add(new("md-tooltip", "/playground/md-tooltip", "Tooltip", snippet31, "component"));
        const string snippet32 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSegmentedButtonSet aria-label="Project view" @bind-Value="_views">
                <MdSegmentedButton Value="list" Label="List" Icon="list" />
                <MdSegmentedButton Value="grid" Label="Grid" Icon="grid_view" />
            </MdSegmentedButtonSet>
            <output data-testid="managed-value" aria-live="polite">C# model: @(string.Join(", ", _views))</output>

            @code {
                private string[] _views = ["list"];
            }
            """;
        entries.Add(new("md-segmented-button-set", "/playground/md-segmented-button-set", "Segmented Button Set", snippet32, "component"));
        entries.Add(new("md-segmented-button", "/playground/md-segmented-button", "Segmented Button", snippet32, "contextual"));
        const string snippet33 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdTabs AriaLabel="Project sections" @bind-ActiveTabIndex="_tab">
                <ChildContent>
                    <MdTab Key="overview" Label="Overview" />
                    <MdTab Key="activity" Label="Activity" />
                </ChildContent>
                <Panels>
                    <MdTabPanels>
                        <MdTabPanel Key="overview" Text="Project overview" />
                        <MdTabPanel Key="activity" Text="Recent project activity" />
                    </MdTabPanels>
                </Panels>
            </MdTabs>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_tab)</output>

            @code {
                private int _tab;
            }
            """;
        entries.Add(new("md-tabs", "/playground/md-tabs", "Tabs", snippet33, "component"));
        entries.Add(new("md-tab", "/playground/md-tab", "Tab", snippet33, "contextual"));
        entries.Add(new("md-tab-panels", "/playground/md-tab-panels", "Tab Panels", snippet33, "contextual"));
        entries.Add(new("md-tab-panel", "/playground/md-tab-panel", "Tab Panel", snippet33, "contextual"));
        const string snippet34 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdNavigationBar aria-label="Destinations" ActiveIndex="_destination">
                <MdNavigationTab Key="home" Label="Home" Icon="home" OnMdTabClick="() => _destination = 0" />
                <MdNavigationTab Key="projects" Label="Projects" Icon="folder" OnMdTabClick="() => _destination = 1" />
            </MdNavigationBar>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_destination)</output>

            @code {
                private int _destination;
            }
            """;
        entries.Add(new("md-navigation-bar", "/playground/md-navigation-bar", "Navigation Bar", snippet34, "component"));
        entries.Add(new("md-navigation-tab", "/playground/md-navigation-tab", "Navigation Tab", snippet34, "contextual"));
        const string snippet35 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdNavigationRail Label="Workspace" OnMdTabChange="args => _rail = args.Value">
                <MdNavigationRailTab Value="home" Label="Home" Icon="home" />
                <MdNavigationRailTab Value="projects" Label="Projects" Icon="folder" />
            </MdNavigationRail>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_rail)</output>

            @code {
                private string _rail = "home";
            }
            """;
        entries.Add(new("md-navigation-rail", "/playground/md-navigation-rail", "Navigation Rail", snippet35, "component"));
        entries.Add(new("md-navigation-rail-tab", "/playground/md-navigation-rail-tab", "Navigation Rail Tab", snippet35, "contextual"));
        const string snippet36 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdBreadcrumbs OnItemSelect="Record">
                <MdBreadcrumbItem Key="home" Label="Home" />
                <MdBreadcrumbItem Key="projects" Label="Projects" />
                <MdBreadcrumbItem Key="aurora" Label="Aurora" />
            </MdBreadcrumbs>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-breadcrumbs", "/playground/md-breadcrumbs", "Breadcrumbs", snippet36, "component"));
        entries.Add(new("md-breadcrumb-item", "/playground/md-breadcrumb-item", "Breadcrumb Item", snippet36, "contextual"));
        const string snippet37 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdStepper Label="Project setup" @bind-Value="_step">
                <MdStep Key="details" Label="Details" ContentText="Describe your project." />
                <MdStep Key="review" Label="Review" ContentText="Review your project." />
            </MdStepper>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_step)</output>

            @code {
                private string _step = "details";
            }
            """;
        entries.Add(new("md-stepper", "/playground/md-stepper", "Stepper", snippet37, "component"));
        entries.Add(new("md-step", "/playground/md-step", "Step", snippet37, "contextual"));
        const string snippet38 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAccordion @bind-Value="_expanded">
                <MdAccordionItem Key="details" HeadlineText="Project details" ContentText="A collaborative workspace for your next idea." />
                <MdAccordionItem Key="team" HeadlineText="Team" ContentText="Ada, Grace and Alan" />
            </MdAccordion>
            <output data-testid="managed-value" aria-live="polite">C# model: @(string.Join(", ", _expanded))</output>

            @code {
                private string[] _expanded = ["details"];
            }
            """;
        entries.Add(new("md-accordion", "/playground/md-accordion", "Accordion", snippet38, "component"));
        entries.Add(new("md-accordion-item", "/playground/md-accordion-item", "Accordion Item", snippet38, "contextual"));
        const string snippet39 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdList aria-label="Projects">
                <MdListItem Key="aurora" Headline="Aurora" SupportingText="Design system" Type="MdListItemType.Button" OnMdClick="Record" />
                <MdListItem Key="orbit" Headline="Orbit" SupportingText="Mobile workspace" Type="MdListItemType.Button" OnMdClick="Record" />
            </MdList>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-list", "/playground/md-list", "List", snippet39, "component"));
        entries.Add(new("md-list-item", "/playground/md-list-item", "List Item", snippet39, "contextual"));
        const string snippet40 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAvatar Name="Ada Lovelace" />
            """;
        entries.Add(new("md-avatar", "/playground/md-avatar", "Avatar", snippet40, "component"));
        const string snippet41 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <div class="example-badge">
                <MdButton Text="Inbox" OnClick="Record" />
                <MdBadge Value="3" aria-label="3 unread messages" />
            </div>
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
            }
            """;
        entries.Add(new("md-badge", "/playground/md-badge", "Badge", snippet41, "component"));
        const string snippet42 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <p>Project overview</p>
            <MdDivider />
            <p>Team activity</p>
            """;
        entries.Add(new("md-divider", "/playground/md-divider", "Divider", snippet42, "component"));
        const string snippet43 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdMeter Label="Project capacity" Value="65" Max="100" ShowValue="true" />
            """;
        entries.Add(new("md-meter", "/playground/md-meter", "Meter", snippet43, "component"));
        const string snippet44 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdStatusDot Inline="true" State="MdStatusDotState.Online" Label="Service online" />
            """;
        entries.Add(new("md-status-dot", "/playground/md-status-dot", "Status Dot", snippet44, "component"));
        const string snippet45 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSkeleton Width="240px" Lines="3" Label="Loading project" />
            """;
        entries.Add(new("md-skeleton", "/playground/md-skeleton", "Skeleton", snippet45, "component"));
        const string snippet46 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdProgressIndicator Label="Upload progress" Value="65" Max="100" />
            """;
        entries.Add(new("md-progress-indicator", "/playground/md-progress-indicator", "Progress Indicator", snippet46, "component"));
        const string snippet47 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdLoadingIndicator Label="Loading projects" />
            """;
        entries.Add(new("md-loading-indicator", "/playground/md-loading-indicator", "Loading Indicator", snippet47, "component"));
        const string snippet48 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSparkline Data="_spark" NoAnimation="true" OnMdSparkClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private readonly double?[] _spark = [2, 5, 3, 8, 6, 10];
            }
            """;
        entries.Add(new("md-sparkline", "/playground/md-sparkline", "Sparkline", snippet48, "component"));
        const string snippet49 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAreaChart Label="Weekly activity" Series="_series" NoAnimation="true" Height="220px" />

            @code {
                private readonly MdChartSeries[] _series = [new([2, 5, 3, 8]) { Label = "Projects" }];
            }
            """;
        entries.Add(new("md-area-chart", "/playground/md-area-chart", "Area Chart", snippet49, "component"));
        const string snippet50 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdBarChart Label="Weekly activity" Series="_series" NoAnimation="true" Height="220px" Clickable="true" OnMdBarClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private readonly MdChartSeries[] _series = [new([2, 5, 3, 8]) { Label = "Projects" }];
            }
            """;
        entries.Add(new("md-bar-chart", "/playground/md-bar-chart", "Bar Chart", snippet50, "component"));
        const string snippet51 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdLineChart Label="Weekly activity" Series="_line" NoAnimation="true" Height="220px" />

            @code {
                private readonly MdLineChartSeries[] _line = [new([new(1, 2), new(2, 5), new(3, 3), new(4, 8)]) { Label = "Projects" }];
            }
            """;
        entries.Add(new("md-line-chart", "/playground/md-line-chart", "Line Chart", snippet51, "component"));
        const string snippet52 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdPieChart Label="Project allocation" Data="_pie" NoAnimation="true" Height="220px" OnMdSliceClick="Record" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_actions)</output>

            @code {
                private int _actions;
                private void Record() => _actions++;
                private readonly MdPieDatum[] _pie = [new("Design", 6), new("Code", 4)];
            }
            """;
        entries.Add(new("md-pie-chart", "/playground/md-pie-chart", "Pie Chart", snippet52, "component"));
        const string snippet53 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdOrganizationChart Label="Project team" Nodes="_team" SelectionMode="MdOrganizationChartSelectionMode.Single" OnMdSelectionChange="args => _person = args.Id" />
            <output data-testid="managed-value" aria-live="polite">C# model: @(_person)</output>

            @code {
                private string _person = "";
                private readonly MdOrganizationChartNode[] _team = [new("ada", "Ada") { Children = [new("grace", "Grace"), new("alan", "Alan")] }];
            }
            """;
        entries.Add(new("md-organization-chart", "/playground/md-organization-chart", "Organization Chart", snippet53, "component"));
        const string snippet54 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdTableContainer Table="_table" @bind-Sort="_sort" OnExpandRequest="change => _expanded = change.Expanded">
                <Toolbar><MdTableToolbar Headline="Projects" SupportingText="Team workspace" /></Toolbar>
                <Pagination><MdTablePagination Count="4" @bind-Value="_page" RowsPerPageOptions="2,4" /></Pagination>
                <ChildContent>
                    <MdTableHead><MdTableRow Key="heading">
                        <MdTableCell><MdTableSortLabel Column="name" Label="Project" /></MdTableCell>
                        <MdTableCell Text="Details" />
                    </MdTableRow></MdTableHead>
                    <MdTableBody>
                        @foreach (var name in VisibleRows)
                        {
                            <MdTableRow @key="name" Key="@name" Details="Project workspace" Expanded="_expanded">
                                <MdTableCell Text="@name" RowHeader="true" />
                                <MdTableCell><MdTableExpandToggle ButtonLabel="Project details" /></MdTableCell>
                            </MdTableRow>
                        }
                    </MdTableBody>
                    <MdTableFoot><MdTableRow Key="footer"><MdTableCell Text="4 projects" /><MdTableCell Text="" /></MdTableRow></MdTableFoot>
                </ChildContent>
            </MdTableContainer>
            <output data-testid="managed-value" aria-live="polite">C# model: @("page " + (_page.Page + 1) + "; sort " + _sort.Direction + "; expanded " + _expanded)</output>

            @code {
                private readonly MdTableSettings _table = new() { Label = "Projects", ColumnTemplate = "1fr 100px" };
                private MdTableSortState _sort = new("", MdTableSortDirection.None);
                private MdTablePageState _page = new(0, 2);
                private bool _expanded;
                private static readonly string[] Projects = ["Aurora", "Orbit", "Atlas", "Nova"];
                private IEnumerable<string> VisibleRows => (_sort.Direction switch
                {
                    MdTableSortDirection.Ascending => Projects.Order(StringComparer.Ordinal),
                    MdTableSortDirection.Descending => Projects.OrderDescending(StringComparer.Ordinal),
                    _ => Projects.AsEnumerable()
                }).Skip(_page.Page * _page.RowsPerPage).Take(_page.RowsPerPage);
            }
            """;
        entries.Add(new("md-table", "/playground/md-table", "Table", snippet54, "component"));
        entries.Add(new("md-table-container", "/playground/md-table-container", "Table Container", snippet54, "component"));
        entries.Add(new("md-table-head", "/playground/md-table-head", "Table Head", snippet54, "contextual"));
        entries.Add(new("md-table-body", "/playground/md-table-body", "Table Body", snippet54, "contextual"));
        entries.Add(new("md-table-foot", "/playground/md-table-foot", "Table Foot", snippet54, "contextual"));
        entries.Add(new("md-table-row", "/playground/md-table-row", "Table Row", snippet54, "contextual"));
        entries.Add(new("md-table-cell", "/playground/md-table-cell", "Table Cell", snippet54, "contextual"));
        entries.Add(new("md-table-toolbar", "/playground/md-table-toolbar", "Table Toolbar", snippet54, "contextual"));
        entries.Add(new("md-table-sort-label", "/playground/md-table-sort-label", "Table Sort Label", snippet54, "contextual"));
        entries.Add(new("md-table-expand-toggle", "/playground/md-table-expand-toggle", "Table Expand Toggle", snippet54, "contextual"));
        entries.Add(new("md-table-pagination", "/playground/md-table-pagination", "Table Pagination", snippet54, "contextual"));
        return entries.OrderBy(entry => entry.Tag, StringComparer.Ordinal).ToArray();
    }
}
