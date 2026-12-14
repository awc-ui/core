# AWCUI.Blazor

Typed Razor components for AWC UI. The wrappers use AWC Core for the rendered controls and manage browser startup, DOM ownership, and Blazor binding.

## Supported profiles for 2.0.0

This candidate promotes the currently implemented typed catalog for normal
application use. Public component names retain their `Md` casing. No
application `NoWarn` entry or `#pragma` suppression is needed for this API.
AWC Core remains the control implementation.

| Profile | Components | Hosting and prerendering |
| --- | --- | --- |
| Baseline | `MdTextField`, `MdCheckbox`, `MdSelect<TValue>`, `MdButton`, and their dependent declarations | Interactive Server, WebAssembly and Auto; prerender enabled or disabled, with the existing Browser-only and optional private SSR contracts |
| Implemented catalog | The remaining typed components and declarations described below | Interactive Server with prerender enabled or disabled; full Core SSR requires the matching optional private SSR provider |

Use `@rendermode InteractiveServer` for the catalog profile with prerendering.
Install the matching `AWCUI.Blazor.Ssr` package in the server and register
`AddAwcBlazorSsr` to render Core shadow markup before browser startup.
`new InteractiveServerRenderMode(prerender: false)` remains available for
interactive-only pages. Extended catalog WebAssembly and Auto support remain
outside this profile.

Support covers the implemented typed members, not every Core API. Advanced
Razor slots, mutable JavaScript engine references, chart export, editable
virtualization and additional hosting combinations remain deferred where
specified below. The member inventory records the detailed omissions.
The Core 2.0 chart declarations `awc-chart-series`, `awc-pie-slice` and
`awc-sparkline-point` do not yet have public Razor adapters. Use the existing
typed chart `Series`/`Data` parameters.
Physical devices, desktop Safari and manual screen readers need their own
dated evidence; an automated WebKit result is not a physical Safari result.

## Try a local package

The candidate targets .NET 10. Add the directory containing the local package to your NuGet sources, then add `AWCUI.Blazor` to your application. In Blazor Web Apps using Interactive WebAssembly or Auto, reference it from both the server and the client project.

From the consuming project, install the exact version from the configured local feed.

```sh
dotnet add package AWCUI.Blazor --version 2.0.0
```

The NuGet IDs are `AWCUI.Blazor` and `AWCUI.Blazor.Ssr`. Assemblies and C# namespaces remain `Awc.Blazor` and `Awc.Blazor.Ssr`; public component names retain their `Md` casing. Static assets remain under `_content/Awc.Blazor/v/<version>/`. The supported initializer is `AWCUI.Blazor.lib.module.js`, loaded automatically by Blazor.

Import the components where you use them, usually in `_Imports.razor`.

```razor
@using Awc.Blazor.Components
```

Register the library in `Program.cs` for each project that renders the components.

```csharp
builder.Services.AddAwcBlazor();
```

In the document's `<head>`, add `<MdHead />` after `<base>` and `<ImportMap />` and before your app styles. Keep the app's Blazor autostart and static asset setup. Add `defer` to the existing `blazor.web.js` tag so a stalled stylesheet can recover during initial navigation in WebKit. The library uses the app's base URL to resolve versioned assets.

## Bind a text field

```razor
<EditForm Model="_model" FormName="profile">
    <MdTextField Label="Display name" @bind-Value="_model.Name" />
</EditForm>

@code {
    private readonly Profile _model = new();

    private sealed class Profile
    {
        public string? Name { get; set; }
    }
}
```

The default commits on input. Use `UpdateOn="MdTextFieldUpdateOn.Change"` to commit on blur or eligible Enter. Clearing the field commits an empty string unless `EmptyCommitsNull` is set. A null model value displays as empty. With the normal `@bind-Value` syntax, assignment happens before any asynchronous `@bind-Value:after` work. An application setter that assigns a stale value after an await can still overwrite the model.

## Choose asynchronous acceptance

Use `ValueContract` when an edit should wait for an application decision
before its value commits. A contract belongs to one attached field. Its
acceptance delegate can return the draft, supply a normalized value, or
reject it with a validation message. It receives a cancellation token and
may overlap with decisions for newer drafts.

```razor
@using Awc.Blazor.Binding

<MdTextField Label="Display name" ValueContract="_name" />
<button type="button" @onclick="ResetName">Reset</button>

@code {
    private readonly MdValueContract<string?> _name = new("", static (draft, _) =>
        Task.FromResult(string.IsNullOrWhiteSpace(draft)
            ? MdEditResult<string?>.Reject("Enter a display name.")
            : MdEditResult<string?>.Accept(draft.Trim())));

    private void ResetName() => _name.Reset("");
}
```

`Reset` advances the authoritative revision, including when the new value
equals the committed value. An older decision cannot commit against that
revision. Use the contract's `Outcome` event to observe the decision. Treat
delegate cancellation as advisory when it initiates work outside Blazor.

Each value contract has one attached control at a time. In `Virtualize`, key
the top-level row with a stable item identifier when a field uses the row's
contract. This keeps the row and its control together as the viewport moves.
Use ordinary `@bind-Value` when multiple controls intentionally show the same
property.

TextField offers Retry when its contract reports a retryable or cancelled edit, when the transport fails, or when the final outcome does not arrive. A previously sent edit is reconciled with the same generation, revision, and sequence. The contract can reattempt a known, uncommitted edit and returns the existing result for a committed edit. A visibly unsaved result requires a new user edit when reconciliation cannot confirm the earlier operation. A draft that never reached transport can be admitted on explicit Retry while its connection and binding remain current. `AwcBlazorOptions.AbandonmentCeiling` bounds how long the library waits for a stalled decision or response.

Checkbox and Select also keep the browser's current choice and offer Retry after a failed or stalled edit. If the binding owner cannot confirm the earlier operation, the control displays “Unsaved input”. Make a new choice to send a fresh edit, or reset the binding to restore its authoritative value. This recovery is scoped to the current connection and does not persist a discrete choice across a reload.

The library observes retained circuit reconnection through `beforeServerStart`, delegating to the host's configured reconnection handler or Blazor's default. The host retains its retry options and reconnection UI. Advanced hosts: JavaScript initializers run concurrently; if a later initializer replaces `options.reconnectionHandler`, compose with the handler already present to retain automatic recovery observation. An intentional replacement remains authoritative, and explicit Retry remains available. [ASP.NET Core circuit reconnection guidance](https://learn.microsoft.com/en-us/aspnet/core/blazor/fundamentals/signalr?view=aspnetcore-10.0)

## Bind checkbox and select values

```razor
<MdCheckbox Label="Accept terms" @bind-Value="_accepted" @bind-Indeterminate="_mixed" />

<MdSelect TValue="Region" Label="Region" @bind-Value="_region">
    <MdSelectOption Value="West" Label="Western region" />
    <MdSelectOption Value="East" Label="Eastern region" />
</MdSelect>

@code {
    private bool _accepted;
    private bool _mixed = true;
    private Region _region = Region.West;
    private enum Region { West, East }
}
```

`MdCheckbox.Value` carries the checked Boolean and `SubmissionValue` is the HTML form value. A user activation clears the mixed state. Setting `Indeterminate` from the model changes the mixed presentation independently of the checked value.

`MdSelect<TValue>` accepts strings, declared enum members and finite built-in numbers, with invariant conversion. Use exact enum member names in declarative options. Empty options commit null for a nullable value type and an empty string for a string model. For reorderable data, supply an ordered `Options` list of `MdSelectOptionData<TValue>`. When both sources are present, `Options` wins and the library logs a diagnostic. Use an explicit `Key` when option values alone cannot identify the item. Declarative options support keyed insertions and removals. Route declarative reorder operations through `Options`.

When the selected option disappears, the form displays a validation message and keeps the bound value. It shows the selection again when the matching option returns. `ResetAsync(value)` applies an authoritative model revision, including a reset to the same value. `FocusAsync()` waits for the current Core trigger to become ready.

Use `aria-describedby` and `aria-errormessage` with IDs in the wrapper's DOM tree. When the browser provides ARIA element reflection, the library routes these references to the interactive element, including an editor inside a shadow root. Use a control's built-in label, supporting text, and error text for content needed on engines without element reflection.

## Submit while edits are pending

Use normal `EditForm` submit callbacks, a submit button, or `form.requestSubmit()`. The library flushes the latest pending TextField, Checkbox, and Select edit before replaying a valid submit with its original submitter. Direct `form.submit()` bypasses the submit event. The browser announces when it is waiting. After the binding owner issues a hold, `AwcSubmitState.IsPending(editContext)` lets the application inspect the form's pending state. If the form changes before the attempt can finish, retry when the browser indicates the attempt ended. Asynchronous persistence started after an ordinary synchronous model assignment does not hold up submit.

## Handle a button command

```razor
<MdButton Text="Save" OnClick="SaveAsync" />
<MdButton Text="Open reports" Href="reports" OnMdClick="OnReportClick" />
<output>@_status</output>

@code {
    private string _status = "";

    private Task SaveAsync()
    {
        _status = "Saved";
        return Task.CompletedTask;
    }

    private void OnReportClick(MdButtonClickEventArgs click) =>
        _status = $"Opened {click.Href}";
}
```

Use `Text` for the button's plain-text label. It fills the default Core slot and supplies the Browser-only readout. The Razor component surface has no child-content parameter.

`OnClick` is the parameterless command callback. Use `OnMdClick` for the typed command detail. `CancelClick` vetoes the command and its default action in the browser. Core excludes hard-disabled buttons from pointer hit testing, so a physical click does not target the button. Native Razor `@onclick` observes a DOM click that bubbles to the Shell, including a programmatically dispatched bubbling click, even if Core suppresses the command. Razor considers `OnClick` and `@onclick` duplicate attributes on the same tag. To use both, pass the native `onclick` callback through `AdditionalAttributes`.

## Browser startup and recovery

The baseline profile covers the four controls above in Server, WebAssembly, and Auto. Each Browser-only control with prerender enabled supplies a static readout. Checkbox, Select and Button become interactive after Core and the Blazor channel are ready. Browser-only hosts can run without Node. With prerender enabled, the Browser-only provider renders the field label and value immediately. Eligible text editors become available after Core upgrades and browser input capture is ready. Drafts entered before Blazor attaches are reconciled against the initial binding. An authoritative model update can supersede an earlier draft.

A field waiting for the Library or Core announces slow loading after two seconds by default. Change that threshold through `AwcBlazorOptions.AssetSlowThreshold` when calling `AddAwcBlazor`. The browser keeps the threshold below `AssetFailureCeiling`, which defaults to ten seconds. An asset failure offers Retry and identifies the risk that reloading can discard unsaved input.

A startup retry can recover an eligible text draft within 15 minutes in the same tab and at the same address. Give the field a unique and stable HTML `id` and set `DraftRecoveryScope` to an opaque value that changes with the user session, record identity, or model reset epoch. Choose a value that is stable for this record across a reload. Recovery is off when the scope is omitted. If it appears inside a form, give the form an HTML `id` or `name`. The browser uses session storage for eligible drafts of up to 4,096 UTF-16 code units and checks the initial model value when recovering. Use `Sensitive="true"` to exclude a field from recovery storage. Password fields and sensitive autocomplete values are excluded automatically.

If an opted-in field has an unacknowledged edit when the page unloads or its Shell is permanently removed, a matching field can offer **Retry** with an unsaved-input status. The field shows the current model until the user confirms. Confirmation issues a new edit with the recovered value. The earlier session's operation retains its own outcome.

## Large edits in Interactive Server

An edit that exceeds the inline SignalR size uses a Blazor stream under the
same edit sequence and acknowledgement rules. The stream is capped at 256 KiB
of UTF-8 Edit JSON. The application keeps its existing SignalR settings.
Command and notification payloads continue to use the inline size limit. If a TextField draft exceeds the limit, the
field retains the text, reports that it could not be saved, and holds form
submission for that draft. Shorten the text before submitting again.

## Migrate existing Core controls

Replace each raw `awc-*` tag with its typed Razor component. Move the label and
presentation values to the component parameters and replace property writes
and interop listeners with `@bind-Value`, typed callbacks, or a value contract.
If a selector relied on a direct child, include the wrapper and the concrete
element name. For example, use `.actions > awc-shell > awc-button` for a button
inside an `.actions` container.

Let `MdHead` supply the packaged Core assets for the converted controls. During
a gradual migration, keep raw controls and their application handlers separate
from wrapper-owned elements. The browser registry shares one definition for
each tag across the document. Use one matching Core release for the whole
page. The library keeps existing constructors. A declared constructor
version that differs from the packaged Core version produces `AWC2001` and the
wrapped control enters its startup recovery state.
A constructor that was already registered at startup and has no supported
version marker produces `AWC2013`. Older Core releases may have no marker.
Use the packaged Core build for deployment qualification.

## Use the private SSR provider

Install `AWCUI.Blazor.Ssr` version `2.0.0` in the ASP.NET Core server project and register it there. Its dependency on `AWCUI.Blazor` is exact; keep both packages in version lockstep. Its private renderer serves the baseline and implemented catalog projections.

```csharp
builder.Services.AddAwcBlazorSsr(options =>
{
    options.NodePath = "/usr/local/bin/node";
});
```

Use `AddAwcBlazor()` in the WebAssembly client project. The server launches one private Node worker over stdio. The provider accepts Node 22.13 or newer on the 22 line, Node 24 and Node 26. The packed SSR consumer has been tested with Node 22.22.0, 24.14.0, and 26.13.1. The worker falls back to Browser-only markup if startup, compatibility or render work fails. The host owns HTTP routing and liveness. Node remains optional for Browser-only consumers.

Keep the `.NET` library, its static assets and the SSR provider at the same version. The browser control channel uses protocol 3. Blazor sends control updates as validated JSON objects and the Checkbox toggle still carries checked and mixed state in one edit. The SSR worker protocol is versioned independently. For a subpath such as `/customer/ui/`, configure the host path base before routing and set the document's `<base>` to that path with a trailing slash. The browser resolves Core, bridge, and CSS URLs relative to it. Keep the versioned assets available for clients using an older document during a rolling deployment, or replace all parts together and let a version mismatch trigger a controlled reload.

The prerendered document contains the displayed content and a bounded identity-restore ledger. Treat the page source as visible to the browser. Draft recovery is a separate opt-in storage mechanism. See [the tested CSP profiles](../../docs/blazor-browser-only-csp.md) and [the identity restoration notes](../../docs/blazor-control-identity.md).

### Enhanced navigation with WebAssembly

An enhanced navigation that replaces the last active WebAssembly root can omit the incoming page's persisted state on ASP.NET Core 10.0.15. We reproduced the resulting host replacement in Interactive WebAssembly and warm Interactive Auto. A fresh publish targeting `net11.0` with the stock ASP.NET Core 11.0.0 browser assets preserved the incoming SSR hosts and shadow roots in Chromium, Firefox, and WebKit. Publishing for .NET 11 matters because the framework fix runs in the browser. [ASP.NET Core fix](https://github.com/dotnet/aspnetcore/pull/68088)

On .NET 10, use `data-enhance-nav="false"` on links to affected pages or `NavigationManager.NavigateTo(uri, forceLoad: true)` for programmatic navigation. Each new document then restores its own prerendered hosts through activation. [Blazor navigation options](https://learn.microsoft.com/aspnet/core/blazor/fundamentals/navigation?view=aspnetcore-10.0)

To retain same-document navigation on .NET 10 with route-local WebAssembly or Auto, keep a small, consistently keyed interactive root next to `<Routes />` in the static layout. Put the anchor in the client project. Use the same render mode as the participating pages. For explicit WASM use `InteractiveWebAssembly`. For Auto use `InteractiveAuto`, so cold visits can start on Server and warm visits can start on WebAssembly.

```razor app-layout
<RendererAnchor @key="RendererAnchorKey" @rendermode="InteractiveAuto" />
<Routes />

@code {
    private const string RendererAnchorKey = "awc-enhanced-navigation";
}
```

The app's `RendererAnchor.razor` can render a single `<span hidden></span>`. Keep the root present across the participating routes. In the tested composition, this keeps the selected renderer active across navigation and can keep the cold Server circuit alive longer.

## Use the bundled font and themes

The library self-hosts Material Symbols Outlined below its versioned asset path. The packaged `woff2` is 3,829,152 bytes as of the 1.1.0 development build. The browser downloads it when a rendered glyph uses the face. Keep the font and its stylesheet together when serving assets from a different location. Theme attributes on a host-owned ancestor, custom properties, and Density parameters can change the appearance without a reload.

## Implemented Server catalog

All examples in this section use Interactive Server. Prerendering is enabled
by default; the optional private SSR provider supplies the full Core markup. Fences labelled `razor server-catalog` are Server-only examples or
fragments; supply the shown state and handlers in your page. They are kept
separate from the baseline examples compiled in all three render modes.

The catalog also includes typed navigation and composition: `MdAppBar`,
`MdToolbar`, `MdList`/`MdListItem`, `MdBreadcrumbs`/`MdBreadcrumbItem`,
`MdNavigationBar`/`MdNavigationTab`, `MdNavigationRail`/`MdNavigationRailTab`,
`MdTabs`/`MdTab`, `MdAccordion`/`MdAccordionItem`, and `MdStepper`/`MdStep`.
Use their implemented keyed declarations, typed data, binding and callbacks.
Their support is the same Server profile; it does not imply
arbitrary Core slot or member coverage.

### Actions

`MdFab` runs in Interactive Server with prerendering enabled or disabled. Its `OnMdClick` callback runs once per
admitted activation. `CancelClick` vetoes it synchronously in the browser.
Supply `Label` as the accessible name and `Icon` for the Material Symbol.
With `Extended` unset, Core chooses extended display when a label is present.

```razor server-catalog
@rendermode InteractiveServer

<MdFab Label="Create" Icon="add" OnMdClick="OnCreate" />

@code {
    private Task OnCreate(MdFabClickEventArgs args) => Task.CompletedTask;
}
```

FAB's loading presentation, arbitrary icon slot, menu morph API,
and other render modes are pending qualification.

The action family also includes `MdIconButton`
and `MdSplitButton` in Interactive Server with optional prerendering.
Use `aria-label` to name an icon-only button and `Label` and `MenuLabel`
to name the leading and trailing split buttons. `CancelClick` applies
synchronously before Core toggles or invokes a default action.
`MdIconButton` sends `OnMdClick` with the selected state and routes
eligible local links through Blazor after the command reaches .NET.
Use `DisableEnhancedNavigation` for Core link behavior. `MdSplitButton`
sends `OnMdLeadingClick` or `OnMdTrailingClick`, with the trailing checked
state available on the latter event. Core updates its state immediately.
Applications can mirror these events and assign `Selected` or
`TrailingChecked` explicitly. Arbitrary slots, loading presentation,
and support for other render modes remain pending.

### button groups

`MdButtonGroup` renders a collection of Core buttons in
Interactive Server with optional prerendering. Give the group an accessible name
using `aria-label`. Each item has a unique, nonempty `Value`. Use `Label`
as the visible text or, with `IconOnly`, provide both a label and an `Icon`.

```razor server-catalog
<MdButtonGroup aria-label="View" Items="@Views"
               OnMdSelectionChange="OnSelection" />

@code {
    private static readonly MdButtonGroupItem[] Views =
    [
        new("list", "List") { InitiallySelected = true },
        new("grid", "Grid") { Icon = "grid_view", IconOnly = true },
    ];

    private void OnSelection(MdButtonGroupSelectionChangeEventArgs args)
    {
        // args.Values, args.Added and args.Removed describe the activation.
    }
}
```

Adding, removing, or reordering items keeps retained entries keyed by
`Value`. `InitiallySelected` seeds new entries. Core owns the live
selection for retained entries, and the ordered group event reports user
activations. Programmatic selection binding, Razor child content, links in
group entries, and other render modes remain deferred.

### segmented selection

`MdSegmentedButtonSet` owns selection for its
`MdSegmentedButton` children in Interactive Server with optional prerendering.

```razor server-catalog
<MdSegmentedButtonSet aria-label="View" Multiselect="true" @bind-Value="Views">
    <MdSegmentedButton Value="list" Label="List" />
    <MdSegmentedButton Value="grid" Label="Grid" />
</MdSegmentedButtonSet>

@code {
    private string[] Views = ["list"];
}
```

Use a `string[]` in both modes. Assign a new array to change the model,
or call `ResetAsync` for an authoritative reset even when the keys are
unchanged. A reset that changes the value also updates the bound model.
The members' unique values identify them across collection
updates. Supply a label or an accessible name for each member.

A single-select set displays the first matching member in display
order. A multi-select set displays all matching members. Model writes
and member changes do not raise `ValueChanged`. The next user edit
delivers the visible selection in display order. A bound field in an
`EditForm` is marked modified by a user edit. Arbitrary slots and
additional render modes remain pending.

### chips

Use `MdChip` in Interactive Server with optional
prerendering. Supply a nonempty `Label` for the visible text and
accessible name. Use `Icon` for a leading Material Symbol.
`TrailingIcon` applies when the remove action is absent. Arbitrary slot
content is pending.

```razor server-catalog
@foreach (var tag in Tags)
{
    <MdChip @key="tag" Label="@tag" Variant="MdChipVariant.Input"
            Selectable="false" OnMdRemove="@(() => Tags.Remove(tag))" />
}

@code {
    private List<string> Tags { get; } = ["Urgent", "Reviewed"];
}
```

The browser cancels Core's self-removal before invoking `OnMdRemove`.
Remove the item from the Razor list when the app accepts the request.
The chip stays mounted while a decision is pending or when removal is
declined. When removing a focused chip, move focus to the next
appropriate action in your Razor list or to a stable control beside it.

A null `Selected` lets Core manage selection in the browser. Pass a
boolean for application-controlled selection. `OnMdSelect` then proposes
the inverse of the displayed value. Assign `args.Selected` to accept
the proposal. Presses made before acceptance each propose from the
displayed value. The app owns the ordering of any asynchronous
application writes. Use `OnMdClick` for body activation. A null
`Removable` or `Selectable` follows Core's variant default.

### badges

Use `MdBadge` in Interactive Server with optional
prerendering. Place it inside a positioned container with visible
overflow. `Variant="MdBadgeVariant.Small"` draws a dot. The large
variant shows text, a capped count, or a Material Symbol from `Icon`.
Use a finite threshold for `Max`. `double.MaxValue` leaves finite
counts uncapped.
`Shape="MdBadgeShape.Circle"` anchors the badge on a circle's rim.
The Core anchor stays at the upper right in both text directions.

```razor server-catalog
<div style="position: relative; display: inline-block">
    <button type="button" aria-label="Inbox, 128 unread">Inbox</button>
    <MdBadge Value="128" Max="99" />
</div>
```

Core supplies the badge's status role and its default name. Use
`aria-labelledby` to give the status more context. Include the full
count in the anchor action's accessible name when the badge caps the
displayed number. Custom icon slot content is pending.

### avatars

Use `MdAvatar` in Interactive Server with optional
prerendering. Provide `Src` for an image and `Name` for derived initials.
`Initials` overrides the derived fallback. Core supplies a person glyph
when no image or initials are available.

```razor server-catalog
<MdAvatar Src="images/ada.png" Name="Ada Lovelace" Size="medium" />
<MdAvatar Name="Grace Hopper" Size="4rem" Shape="MdAvatarShape.Rounded" />
```

Name precedence is `Label`, `Alt`, then `Name`. With all of them empty
the avatar is decorative. `OnMdLoad` and `OnMdError` include the
current `Src` string. Use a short hosted URL when a Server callback is
required. Long inline data URLs can exceed the Server notification
limit and still render without a callback. Preset size names and CSS
lengths share the same Core size pipeline. The public
`--md-avatar-size` CSS variable overrides the `Size` parameter.
Custom Razor fallback content is pending.

### divider

Use `MdDivider` in Interactive Server with optional
prerendering. `Inset` adds space at both ends. `InsetStart` and
`InsetEnd` choose a logical end. Core uses `InsetEnd` when both
single-end flags are set. For a vertical divider, use a row
container with space for the divider to stretch.

```razor server-catalog
<MdDivider Inset="true" />
```

Core owns the separator role and orientation and supports the public
`--md-divider-thickness` and `--md-divider-color` CSS variables.

### loading indicator

Use `MdLoadingIndicator` in Interactive Server
with optional prerendering. Render it while work is pending and supply a
label that describes the operation. An empty or whitespace-only label
uses `Loading`. Core exposes an indeterminate progressbar. The functional shape animation becomes an opacity pulse
when reduced motion is enabled.

```razor server-catalog
@if (IsLoading)
{
    <MdLoadingIndicator Label="Loading results"
                        Variant="MdLoadingIndicatorVariant.Contained" />
}
```

### progress indicator

Use `MdProgressIndicator` in Interactive Server
with optional prerendering. Set `Value` and a positive `Max` to report progress
in your own units. Set `Indeterminate` when the total is unknown. Supply a
descriptive `Label` for the accessible name.

```razor server-catalog
<MdProgressIndicator @key="TransferId"
                     Label="File transfer" Value="@BytesSent" Max="@TotalBytes"
                     Complete="@TransferComplete" OnComplete="ShowTransferResult" />
```

Set `Complete` after the determinate indicator mounts to request Core's
completion animation. `OnComplete` runs when Core finishes that animation.
Completion is terminal for that indicator instance. Change its Razor key
for the next operation. The flat circular variant leaves an empty track
visible after completion.

### meter

Use `MdMeter` in Interactive Server with optional
prerendering. A meter presents a read-only measurement inside a known range.
Use `Label` for the accessible name. `ShowLabel` and `ShowValue` display
the same name and reading alongside the bar or ring.

```razor server-catalog
<MdMeter Label="Capacity used" Min="20" Max="120" Value="45"
         ShowLabel="true" ShowValue="true" Locale="en-US" />
```

Core clamps the reading to the range and displays its relative percentage
by default. A maximum below the minimum collapses the range at its minimum.
`FormatOptions` formats the clamped reading with browser Intl. For example,
use `new MdMeterFormatOptions { Style = "unit", Unit = "gigabyte" }` to show a
storage value in gigabytes. `ValueText` replaces the formatted text in both
the accessible and visible reading. `Color` also accepts custom theme role
names. Circular stroke thickness is capped at one third of the ring
diameter to keep the center open.

### skeleton

Use `MdSkeleton` in Interactive Server with optional
prerendering. Choose `Text`, `Rectangular`, `Rounded`, or `Circular`.
`Lines` accepts whole numbers from 1 to 100. Use CSS lengths with
`Width` and `Height`. `FullHeight` needs a container with a definite
height to stretch through it. A circular skeleton stays square. When both
stretch flags are set, the container height determines its diameter.

```razor server-catalog
@if (IsLoading)
{
    <MdSkeleton Label="Loading article" Lines="3"
                Animation="MdSkeletonAnimation.Wave" />
}
```

Set `Announce="false"` when the surrounding region already reports the
loading state. The wrapper paints the loading shape immediately upon
activation. Core's pulse and shimmer treatments remain available and
honor the browser's reduced-motion preference.

### status dot

Use `MdStatusDot` in Interactive Server with optional
prerendering. Use `Inline` to place the dot next to text. To overlay a dot
on an avatar, put it inside the avatar's positioned container and use
`Shape="MdStatusDotShape.Circle"` for a round anchor.

```razor server-catalog
<MdStatusDot Inline="true" State="MdStatusDotState.Online" />
<span>Online</span>
```

Pair the state color with visible text. The dot is decorative by default.
Set `Label` for a named image, or combine a label with `Live` for a status
region. Core's live pulse follows the browser's reduced-motion preference.

### autocomplete

Use `MdAutocomplete` in Interactive Server with optional
prerendering. The wrapper binds one selected string, with an empty string
representing no selection. `Options` accepts `MdSelectOptionData<string>`
entries. Provide `Label` for the combobox’s accessible name. An omitted or
blank option label uses its value as the display text.

```razor server-catalog
<MdAutocomplete Label="Destination" Options="Cities" @bind-Value="City" />

@code {
    private string City = "bos";
    private static readonly MdSelectOptionData<string>[] Cities =
    [
        new("bos") { Label = "Boston" },
        new("sea") { Label = "Seattle" },
    ];
}
```

Typing filters the options and raises `OnMdInput`. Selecting an option
commits `Value` to the form. `FreeSolo` also allows committing free text.
Use `ResetAsync` to replace the current query, including when resetting
back to the same selected value. A native form reset restores the committed
Blazor selection. Multiple selection and virtualization are outside this release.

### search and one-time code

`MdSearch` exposes the built-in docked bar in Interactive Server
with prerendering enabled or disabled. Bind `Value` to the current query. Use
`OnMdSearch` for the trimmed, deduplicated query after Core's `Debounce`
interval, and `OnMdSubmit` to act on Enter. Provide `InputAriaLabel` to
name the editor. This release covers the built-in bar and Core's clear and
loading controls. Custom results and triggers, fullscreen and voice remain
outside this release.

`MdOtpField` binds the current code as a string in the same
render mode. Use `Required` to require all characters and `AutoSubmit` to
submit through the normal form pipeline after completion. `Length`,
`ValidationType` and `Transform` are chosen when the field is initialized.
Applications should supply programmatic values that already match that
format. `ResetAsync("")` clears the code. Keep one-time codes in memory only.
The wrapper excludes them from draft storage and the browser's restoration
state.

```razor server-catalog
<MdSearch InputAriaLabel="Find a book" @bind-Value="Query" Debounce="180" />
<MdOtpField Label="Verification code" @bind-Value="Code" Required Mask />
```

### rating

`MdRating<TValue>` binds a finite score in Interactive Server
with prerendering enabled or disabled. Use `int` or `int?` for whole values and
`double` or `double?` when enabling half stars with `Precision="0.5"`.
An empty nullable score displays zero. Clearing with Core's keyboard or
pointer action commits numeric zero. Use `ResetAsync(null)` on a nullable
rating to restore the empty model value.

```razor server-catalog
<MdRating TValue="double?" RatingLabel="Book rating" Precision="0.5" @bind-Value="Score" />
```

### number field and slider

`MdNumberField<TValue>` keeps localized input text in Core and
binds a number when the user commits. Provide `Locale` for the display and
keyboard parsing rules. An empty field binds null for a nullable number.
Use `ResetAsync` to replace the current draft with a model value.

`MdSlider<TValue>` covers the one-thumb slider. The thumb moves
locally while dragging. `OnMdInput` observes progress and `Value` commits
on release or a keyboard change. A nullable model can start with the
thumb at the midpoint and no native form entry. An explicit value must
align with the configured step. Range sliders require
a separate two-value binding contract.

Both components use invariant `int`, `double`, and nullable models in
Interactive Server with optional prerendering.

### switch

`MdSwitch` binds a `bool` to Core's selected state in
Interactive Server with optional prerendering. Give the switch an accessible
name through a native label associated with its `id`, `aria-label`, or
`aria-labelledby`. When selected, the named switch submits its string
`SubmissionValue` through native form data. `SoftDisabled` keeps it
keyboard-focusable and prevents activation.

```razor server-catalog
<label for="alerts-toggle">Enable alerts</label>
<MdSwitch id="alerts-toggle" name="alerts" SubmissionValue="enabled"
          @bind-Value="AlertsEnabled" />
```

### multi-select

`MdMultiSelect` binds an ordered `string[]` in Interactive
Server with optional prerendering. Use the same `MdSelectOption` component as
single selection. Give each option a unique nonempty `Value` and use a
matching Razor `@key` for dynamic options. An explicit `Key` needs to equal
`Value`. Use an empty array for an empty selection. Missing option values
remain in the model and cause validation until the options arrive or the
user replaces the selection.

```razor server-catalog
<MdMultiSelect Label="Tags" Name="tags" @bind-Value="Tags">
    <MdSelectOption Value="active" Label="Active" />
    <MdSelectOption Value="review" Label="For review" />
</MdMultiSelect>
```

### radio, pickers, transfer list and card

These components run with Interactive Server and optional prerendering.

- `MdRadio` binds a standalone boolean. Use `MdRadioGroup`
  for one nullable selection and give each radio a unique
  `Key`. Set `SubmissionValue` independently for native submission.
- `MdDatePicker` binds a nullable `yyyy-MM-dd` string for a
  calendar date, with supported years 1000–9999. `Locale` controls display.
- `MdTimePicker` binds a nullable `HH:mm` string. The 12-hour
  and 24-hour presentations use the same bound format.
- `MdColorPicker` binds the confirmed hex color. The inline
  presentation is included in this release.
- `MdTransferList` binds the ordered keys of the target items.
  Use an empty array for an empty target.
- `MdCard` uses typed text and supports keyboard activation
  for interactive cards. Arbitrary slot content is deferred.

```razor server-catalog
<MdRadioGroup Name="delivery" aria-label="Delivery" @bind-Value="Delivery">
    <MdRadio Key="standard" SubmissionValue="standard" aria-label="Standard" />
    <MdRadio Key="express" SubmissionValue="express" aria-label="Express" />
</MdRadioGroup>
<MdDatePicker Label="Appointment date" @bind-Value="AppointmentDate" />
<MdTimePicker Label="Appointment time" @bind-Value="AppointmentTime" />
```

### menus and feedback

These components run with Interactive Server and optional prerendering.

- `MdMenu` anchors to an existing element ID. Declare direct
  keyed `MdMenuItem`, `MdMenuItemGroup`, and `MdSubMenuItem` children. Use
  `CancelClick` and `CancelDismiss` for synchronous browser decisions.
  The managed callbacks report accepted commands and completed closure.
- `MdFabMenu` anchors to an `MdFab` with an ID. Declare keyed
  `MdFabMenuItem` children. `ShowAsync` and `CloseAsync` request a
  transition. Wait for `OnMdClose` before removing an open menu.
- `MdSnackbar` opens on `ShowAsync` and leaves focus on the
  invoking control. Use `OnMdAction` and the typed close reason to handle
  actions. `OnClosed` fires after exit and conditional focus restoration.
- `MdTooltip` takes `AnchorId` and `Text`. Give the trigger
  its own accessible name. For `MdButton`, set `Text`. The tooltip
  adds a description to the interactive trigger and can open on focus,
  pointer hover, or `ShowAsync`.

```razor server-catalog
<MdButton id="project-options" Text="Project options" />
<MdMenu Anchor="project-options">
    <MdMenuItem Key="archive" Headline="Archive project" OnMdClick="ArchiveAsync" />
</MdMenu>

<MdButton id="save-project" Text="Save project" OnClick="SaveAsync" />
<MdTooltip AnchorId="save-project" Text="Save changes to the current project" />
```

### dialogs, sheets and tab panels

- `MdDialog`, `MdBottomSheet`, and `MdSideSheet`
  use `@bind-Open` for application-owned state.
  `OnCloseRequested` reports the accepted reason and `OnClosed` runs after
  the Core exit transition. Keep the dialog or sheet mounted until exit
  completes. `BlockUserClose` can veto user dismissal in the browser.
- `MdTabPanels` goes inside the `Panels` fragment of
  `MdTabs`. Give each `MdTabPanel` a `Key` matching its
  tab and set `Text`. Panels follow tab order. Tabs without a typed
  panel use their existing `PanelText`. Standalone panel groups and
  arbitrary panel markup remain deferred.

These components use Interactive Server with prerendering enabled or disabled.

### tables

`MdTable` accepts direct section, row, and cell declarations
or a typed `Data` value. Use `MdTableContainer` for a
scrollable viewport with the same direct declarations or data. Give
each row a stable key within its section. Set `RowHeader` on body or
footer cells that label their rows.

- Use a keyed `MdTableSortLabel` in a header cell and apply the sort
  proposal with the matching row order. Use `MdTableExpandToggle` in
  a body cell and apply the proposed expansion to the keyed row.
- `MdTablePagination` and `MdTableToolbar` occupy the corresponding
  named slots on `MdTableContainer`. Set page index and size together.
- Set `MdTableData.BodyWindow` when you supply a contiguous read-only
  subset. Publish its absolute offset and total body count with those
  rows. Rows kept in the window preserve identity. The application
  supplies each window. Editable virtualization remains deferred.

These components use Interactive Server with prerendering enabled or disabled.

### charts

- `MdSparkline` takes up to 16,384 finite or nullable values. A null
  represents a gap, and `OnMdSparkClick` reports the point index and value.
- `MdAreaChart` and `MdBarChart` use category-indexed `MdChartSeries`.
  `MdLineChart` uses numeric `MdLineChartSeries` and `MdChartPoint`.
  `MdPieChart` uses nonnegative `MdPieDatum` values. Active component
  references expose `ResizeAsync` and `RefreshThemeAsync`. Area, Bar,
  and Line also expose `SetZoomAsync` and `ResetZoomAsync`.
- `MdOrganizationChart` accepts typed `MdOrganizationChartNode`
  records with stable chart-wide IDs, up to 256 nodes and 10 levels.
  Core owns local selection and expansion. The managed callbacks report
  the resulting state.

These components use Interactive Server with prerendering enabled or disabled.
With the matching SSR provider, Core supplies a visible initial plot and
accessible data before the browser canvas is ready. Responsive tick density
can change when the browser measures the container: a wide category plot
can add labels, and a narrow side legend can remove overlapping labels.
The plot stays visible during that handoff; pixel-for-pixel label identity
is not promised. Use the same Core theme tokens and fonts on the server
page and the interactive page.

Synchronous formatters, mutable JavaScript engine references, chart
export, and unqualified rich slots remain deferred. Provide a text
alternative when readers need the numeric data behind a plot.

## Verify a local package or inspect coverage

The [baseline external consumer](consumer/README.md) installs the package in a fresh application, runs `dotnet publish`, and exercises all four baseline controls in a form. Its default form smoke clicks Save after the model has acknowledged the edit. The laboratory's submit tests deliberately hold edits across the Blazor transport. The independent [catalog delivery consumer](consumer/CATALOG-DELIVERY.md) compiles the implemented public Md catalog without suppressions and samples semantic families in Server with optional prerendering. Neither smoke replaces the declared integration tests.

From the repository root, generate a complete member inventory with:

```sh
node packages/blazor/scripts/catalog-coverage.mjs > awc-blazor-coverage.json
```

The exhaustive qualification workflow can publish the catalog inventory and a generated component summary with its evidence. To reproduce it, pass `--results <browser-results.json> --results <consumer-results.json>` with both result files from the same NuGet package pair. Use `--markdown` for the component summary. The inventory lists qualification status and the reason for each explicitly deferred member. The [qualification matrix](qualification-matrix.json) links development test profiles to their exact scenarios.

The [local delivery procedure](../../docs/blazor-prerelease-validation.md) separates
candidate execution from retained baseline evidence and from the optional
exhaustive hosted/manual release verifier. This candidate is prepared locally;
these instructions do not assert publication or a completed CI/manual run.
