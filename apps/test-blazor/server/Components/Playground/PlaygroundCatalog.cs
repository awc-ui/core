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
        new("awc-ripple", "Internal Core effect; not a public Razor component."),
        new("awc-chart-series", "Newer native catalog declaration; this Blazor version uses typed chart series data."),
        new("awc-pie-slice", "Newer native catalog declaration; this Blazor version uses MdPieDatum data."),
        new("awc-sparkline-point", "Newer native catalog declaration; this Blazor version uses a numeric data sequence.")
    ];

    public static IReadOnlyList<PlaygroundEntry> Components { get; } = Build();
    public static PlaygroundEntry? Find(string tag) => Components.FirstOrDefault(entry => entry.Tag == tag);
    public static string Family(string tag) => tag switch
    {
        "awc-text-field" => "Inputs",
        "awc-checkbox" => "Inputs",
        "awc-switch" => "Inputs",
        "awc-select" or "awc-select-option" => "Inputs",
        "awc-multi-select" => "Inputs",
        "awc-autocomplete" => "Inputs",
        "awc-search" => "Inputs",
        "awc-number-field" => "Inputs",
        "awc-slider" => "Inputs",
        "awc-rating" => "Inputs",
        "awc-radio" => "Inputs",
        "awc-otp-field" => "Inputs",
        "awc-date-picker" => "Inputs",
        "awc-time-picker" => "Inputs",
        "awc-color-picker" => "Inputs",
        "awc-transfer-list" => "Inputs",
        "awc-button" => "Actions",
        "awc-icon-button" => "Actions",
        "awc-fab" => "Actions",
        "awc-split-button" => "Actions",
        "awc-chip" => "Actions",
        "awc-card" => "Actions",
        "awc-app-bar" => "Actions",
        "awc-button-group" => "Actions",
        "awc-toolbar" => "Actions",
        "awc-menu" or "awc-menu-item" or "awc-menu-item-group" or "awc-sub-menu-item" => "Actions",
        "awc-fab-menu" or "awc-fab-menu-item" => "Actions",
        "awc-dialog" => "Overlays",
        "awc-bottom-sheet" => "Overlays",
        "awc-side-sheet" => "Overlays",
        "awc-snackbar" => "Overlays",
        "awc-tooltip" => "Overlays",
        "awc-segmented-button-set" or "awc-segmented-button" => "Navigation",
        "awc-tabs" or "awc-tab" or "awc-tab-panels" or "awc-tab-panel" => "Navigation",
        "awc-navigation-bar" or "awc-navigation-tab" => "Navigation",
        "awc-navigation-rail" or "awc-navigation-rail-tab" => "Navigation",
        "awc-breadcrumbs" or "awc-breadcrumb-item" => "Navigation",
        "awc-stepper" or "awc-step" => "Navigation",
        "awc-accordion" or "awc-accordion-item" => "Content",
        "awc-list" or "awc-list-item" => "Content",
        "awc-avatar" => "Content",
        "awc-badge" => "Content",
        "awc-divider" => "Content",
        "awc-meter" => "Content",
        "awc-status-dot" => "Content",
        "awc-skeleton" => "Content",
        "awc-progress-indicator" => "Content",
        "awc-loading-indicator" => "Content",
        "awc-sparkline" => "Data",
        "awc-area-chart" => "Data",
        "awc-bar-chart" => "Data",
        "awc-line-chart" => "Data",
        "awc-pie-chart" => "Data",
        "awc-organization-chart" => "Data",
        "awc-table" or "awc-table-container" or "awc-table-head" or "awc-table-body" or "awc-table-foot" or "awc-table-row" or "awc-table-cell" or "awc-table-toolbar" or "awc-table-sort-label" or "awc-table-expand-toggle" or "awc-table-pagination" => "Table",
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
        entries.Add(new("awc-text-field", "/playground/awc-text-field", "Text Field", snippet0, "component"));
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
        entries.Add(new("awc-checkbox", "/playground/awc-checkbox", "Checkbox", snippet1, "component"));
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
        entries.Add(new("awc-switch", "/playground/awc-switch", "Switch", snippet2, "component"));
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
        entries.Add(new("awc-select", "/playground/awc-select", "Select", snippet3, "component"));
        entries.Add(new("awc-select-option", "/playground/awc-select-option", "Select Option", snippet3, "contextual"));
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
        entries.Add(new("awc-multi-select", "/playground/awc-multi-select", "Multi Select", snippet4, "component"));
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
        entries.Add(new("awc-autocomplete", "/playground/awc-autocomplete", "Autocomplete", snippet5, "component"));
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
        entries.Add(new("awc-search", "/playground/awc-search", "Search", snippet6, "component"));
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
        entries.Add(new("awc-number-field", "/playground/awc-number-field", "Number Field", snippet7, "component"));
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
        entries.Add(new("awc-slider", "/playground/awc-slider", "Slider", snippet8, "component"));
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
        entries.Add(new("awc-rating", "/playground/awc-rating", "Rating", snippet9, "component"));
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
        entries.Add(new("awc-radio", "/playground/awc-radio", "Radio", snippet10, "component"));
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
        entries.Add(new("awc-otp-field", "/playground/awc-otp-field", "Otp Field", snippet11, "component"));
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
        entries.Add(new("awc-date-picker", "/playground/awc-date-picker", "Date Picker", snippet12, "component"));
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
        entries.Add(new("awc-time-picker", "/playground/awc-time-picker", "Time Picker", snippet13, "component"));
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
        entries.Add(new("awc-color-picker", "/playground/awc-color-picker", "Color Picker", snippet14, "component"));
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
        entries.Add(new("awc-transfer-list", "/playground/awc-transfer-list", "Transfer List", snippet15, "component"));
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
        entries.Add(new("awc-button", "/playground/awc-button", "Button", snippet16, "component"));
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
        entries.Add(new("awc-icon-button", "/playground/awc-icon-button", "Icon Button", snippet17, "component"));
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
        entries.Add(new("awc-fab", "/playground/awc-fab", "Fab", snippet18, "component"));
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
        entries.Add(new("awc-split-button", "/playground/awc-split-button", "Split Button", snippet19, "component"));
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
        entries.Add(new("awc-chip", "/playground/awc-chip", "Chip", snippet20, "component"));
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
        entries.Add(new("awc-card", "/playground/awc-card", "Card", snippet21, "component"));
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
        entries.Add(new("awc-app-bar", "/playground/awc-app-bar", "App Bar", snippet22, "component"));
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
        entries.Add(new("awc-button-group", "/playground/awc-button-group", "Button Group", snippet23, "component"));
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
        entries.Add(new("awc-toolbar", "/playground/awc-toolbar", "Toolbar", snippet24, "component"));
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
        entries.Add(new("awc-menu", "/playground/awc-menu", "Menu", snippet25, "component"));
        entries.Add(new("awc-menu-item", "/playground/awc-menu-item", "Menu Item", snippet25, "contextual"));
        entries.Add(new("awc-menu-item-group", "/playground/awc-menu-item-group", "Menu Item Group", snippet25, "contextual"));
        entries.Add(new("awc-sub-menu-item", "/playground/awc-sub-menu-item", "Sub Menu Item", snippet25, "contextual"));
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
        entries.Add(new("awc-fab-menu", "/playground/awc-fab-menu", "Fab Menu", snippet26, "component"));
        entries.Add(new("awc-fab-menu-item", "/playground/awc-fab-menu-item", "Fab Menu Item", snippet26, "contextual"));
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
        entries.Add(new("awc-dialog", "/playground/awc-dialog", "Dialog", snippet27, "component"));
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
        entries.Add(new("awc-bottom-sheet", "/playground/awc-bottom-sheet", "Bottom Sheet", snippet28, "component"));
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
        entries.Add(new("awc-side-sheet", "/playground/awc-side-sheet", "Side Sheet", snippet29, "component"));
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
        entries.Add(new("awc-snackbar", "/playground/awc-snackbar", "Snackbar", snippet30, "component"));
        const string snippet31 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdButton id="preview-tooltip-anchor" Text="Hover or focus me" />
            <MdTooltip AnchorId="preview-tooltip-anchor" Text="Save this project" />
            """;
        entries.Add(new("awc-tooltip", "/playground/awc-tooltip", "Tooltip", snippet31, "component"));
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
        entries.Add(new("awc-segmented-button-set", "/playground/awc-segmented-button-set", "Segmented Button Set", snippet32, "component"));
        entries.Add(new("awc-segmented-button", "/playground/awc-segmented-button", "Segmented Button", snippet32, "contextual"));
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
        entries.Add(new("awc-tabs", "/playground/awc-tabs", "Tabs", snippet33, "component"));
        entries.Add(new("awc-tab", "/playground/awc-tab", "Tab", snippet33, "contextual"));
        entries.Add(new("awc-tab-panels", "/playground/awc-tab-panels", "Tab Panels", snippet33, "contextual"));
        entries.Add(new("awc-tab-panel", "/playground/awc-tab-panel", "Tab Panel", snippet33, "contextual"));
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
        entries.Add(new("awc-navigation-bar", "/playground/awc-navigation-bar", "Navigation Bar", snippet34, "component"));
        entries.Add(new("awc-navigation-tab", "/playground/awc-navigation-tab", "Navigation Tab", snippet34, "contextual"));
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
        entries.Add(new("awc-navigation-rail", "/playground/awc-navigation-rail", "Navigation Rail", snippet35, "component"));
        entries.Add(new("awc-navigation-rail-tab", "/playground/awc-navigation-rail-tab", "Navigation Rail Tab", snippet35, "contextual"));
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
        entries.Add(new("awc-breadcrumbs", "/playground/awc-breadcrumbs", "Breadcrumbs", snippet36, "component"));
        entries.Add(new("awc-breadcrumb-item", "/playground/awc-breadcrumb-item", "Breadcrumb Item", snippet36, "contextual"));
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
        entries.Add(new("awc-stepper", "/playground/awc-stepper", "Stepper", snippet37, "component"));
        entries.Add(new("awc-step", "/playground/awc-step", "Step", snippet37, "contextual"));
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
        entries.Add(new("awc-accordion", "/playground/awc-accordion", "Accordion", snippet38, "component"));
        entries.Add(new("awc-accordion-item", "/playground/awc-accordion-item", "Accordion Item", snippet38, "contextual"));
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
        entries.Add(new("awc-list", "/playground/awc-list", "List", snippet39, "component"));
        entries.Add(new("awc-list-item", "/playground/awc-list-item", "List Item", snippet39, "contextual"));
        const string snippet40 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAvatar Name="Ada Lovelace" />
            """;
        entries.Add(new("awc-avatar", "/playground/awc-avatar", "Avatar", snippet40, "component"));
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
        entries.Add(new("awc-badge", "/playground/awc-badge", "Badge", snippet41, "component"));
        const string snippet42 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <p>Project overview</p>
            <MdDivider />
            <p>Team activity</p>
            """;
        entries.Add(new("awc-divider", "/playground/awc-divider", "Divider", snippet42, "component"));
        const string snippet43 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdMeter Label="Project capacity" Value="65" Max="100" ShowValue="true" />
            """;
        entries.Add(new("awc-meter", "/playground/awc-meter", "Meter", snippet43, "component"));
        const string snippet44 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdStatusDot Inline="true" State="MdStatusDotState.Online" Label="Service online" />
            """;
        entries.Add(new("awc-status-dot", "/playground/awc-status-dot", "Status Dot", snippet44, "component"));
        const string snippet45 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdSkeleton Width="240px" Lines="3" Label="Loading project" />
            """;
        entries.Add(new("awc-skeleton", "/playground/awc-skeleton", "Skeleton", snippet45, "component"));
        const string snippet46 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdProgressIndicator Label="Upload progress" Value="65" Max="100" />
            """;
        entries.Add(new("awc-progress-indicator", "/playground/awc-progress-indicator", "Progress Indicator", snippet46, "component"));
        const string snippet47 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdLoadingIndicator Label="Loading projects" />
            """;
        entries.Add(new("awc-loading-indicator", "/playground/awc-loading-indicator", "Loading Indicator", snippet47, "component"));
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
        entries.Add(new("awc-sparkline", "/playground/awc-sparkline", "Sparkline", snippet48, "component"));
        const string snippet49 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdAreaChart Label="Weekly activity" Series="_series" NoAnimation="true" Height="220px" />

            @code {
                private readonly MdChartSeries[] _series = [new([2, 5, 3, 8]) { Label = "Projects" }];
            }
            """;
        entries.Add(new("awc-area-chart", "/playground/awc-area-chart", "Area Chart", snippet49, "component"));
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
        entries.Add(new("awc-bar-chart", "/playground/awc-bar-chart", "Bar Chart", snippet50, "component"));
        const string snippet51 = """
            @using Awc.Blazor.Components
            @using Microsoft.AspNetCore.Components.Web
            @rendermode @(new InteractiveServerRenderMode(prerender: true))

            <MdLineChart Label="Weekly activity" Series="_line" NoAnimation="true" Height="220px" />

            @code {
                private readonly MdLineChartSeries[] _line = [new([new(1, 2), new(2, 5), new(3, 3), new(4, 8)]) { Label = "Projects" }];
            }
            """;
        entries.Add(new("awc-line-chart", "/playground/awc-line-chart", "Line Chart", snippet51, "component"));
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
        entries.Add(new("awc-pie-chart", "/playground/awc-pie-chart", "Pie Chart", snippet52, "component"));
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
        entries.Add(new("awc-organization-chart", "/playground/awc-organization-chart", "Organization Chart", snippet53, "component"));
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
        entries.Add(new("awc-table", "/playground/awc-table", "Table", snippet54, "component"));
        entries.Add(new("awc-table-container", "/playground/awc-table-container", "Table Container", snippet54, "component"));
        entries.Add(new("awc-table-head", "/playground/awc-table-head", "Table Head", snippet54, "contextual"));
        entries.Add(new("awc-table-body", "/playground/awc-table-body", "Table Body", snippet54, "contextual"));
        entries.Add(new("awc-table-foot", "/playground/awc-table-foot", "Table Foot", snippet54, "contextual"));
        entries.Add(new("awc-table-row", "/playground/awc-table-row", "Table Row", snippet54, "contextual"));
        entries.Add(new("awc-table-cell", "/playground/awc-table-cell", "Table Cell", snippet54, "contextual"));
        entries.Add(new("awc-table-toolbar", "/playground/awc-table-toolbar", "Table Toolbar", snippet54, "contextual"));
        entries.Add(new("awc-table-sort-label", "/playground/awc-table-sort-label", "Table Sort Label", snippet54, "contextual"));
        entries.Add(new("awc-table-expand-toggle", "/playground/awc-table-expand-toggle", "Table Expand Toggle", snippet54, "contextual"));
        entries.Add(new("awc-table-pagination", "/playground/awc-table-pagination", "Table Pagination", snippet54, "contextual"));
        return entries.OrderBy(entry => entry.Tag, StringComparer.Ordinal).ToArray();
    }
}
