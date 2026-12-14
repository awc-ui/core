import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { loadRegistry } from "../../generator/diagnostics/registry.mjs";
import { COMMAND, GENERATED_DIRECTORY, METADATA_TABLE, SSR_METADATA_TABLE } from "../../generator/emit.mjs";
import { build, buildFromDocuments, generate } from "../../generator/generate.mjs";
import { BINDING_FILE, METADATA_FILE, loadInputs } from "../../generator/inputs.mjs";
// Test-only reads of Core (Story 1.16): its class rule and its component sources.
import { reserved as coreReserved } from "../../../core/ssr/classes-internal.mjs";
import { mapPropertyType, pascal } from "../../generator/types.mjs";

const realRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const registry = loadRegistry({ root: realRoot, scan: false }).entries;
const TEXT_FIELD = `${GENERATED_DIRECTORY}/MdTextField.g.cs`;
const TEXT_FIELD_REQUEST = `${GENERATED_DIRECTORY}/MdTextFieldPrerenderRequest.g.cs`;
const CHECKBOX = `${GENERATED_DIRECTORY}/MdCheckbox.g.cs`;
const CHECKBOX_REQUEST = `${GENERATED_DIRECTORY}/MdCheckboxPrerenderRequest.g.cs`;
const SELECT = `${GENERATED_DIRECTORY}/MdSelect.g.cs`;
const SELECT_REQUEST = `${GENERATED_DIRECTORY}/MdSelectPrerenderRequest.g.cs`;
const SELECT_OPTION = `${GENERATED_DIRECTORY}/MdSelectOption.g.cs`;
const SELECT_OPTION_REQUEST = `${GENERATED_DIRECTORY}/MdSelectOptionPrerenderRequest.g.cs`;
const BUTTON = `${GENERATED_DIRECTORY}/MdButton.g.cs`;
const BUTTON_REQUEST = `${GENERATED_DIRECTORY}/MdButtonPrerenderRequest.g.cs`;
const BUTTON_GROUP = `${GENERATED_DIRECTORY}/MdButtonGroup.g.cs`;
const BUTTON_GROUP_REQUEST = `${GENERATED_DIRECTORY}/MdButtonGroupPrerenderRequest.g.cs`;
const AVATAR = `${GENERATED_DIRECTORY}/MdAvatar.g.cs`;
const AVATAR_REQUEST = `${GENERATED_DIRECTORY}/MdAvatarPrerenderRequest.g.cs`;
const BADGE = `${GENERATED_DIRECTORY}/MdBadge.g.cs`;
const BADGE_REQUEST = `${GENERATED_DIRECTORY}/MdBadgePrerenderRequest.g.cs`;
const CHIP = `${GENERATED_DIRECTORY}/MdChip.g.cs`;
const CHIP_REQUEST = `${GENERATED_DIRECTORY}/MdChipPrerenderRequest.g.cs`;
const DIVIDER = `${GENERATED_DIRECTORY}/MdDivider.g.cs`;
const DIVIDER_REQUEST = `${GENERATED_DIRECTORY}/MdDividerPrerenderRequest.g.cs`;
const LOADING_INDICATOR = `${GENERATED_DIRECTORY}/MdLoadingIndicator.g.cs`;
const LOADING_INDICATOR_REQUEST = `${GENERATED_DIRECTORY}/MdLoadingIndicatorPrerenderRequest.g.cs`;
const METER = `${GENERATED_DIRECTORY}/MdMeter.g.cs`;
const METER_REQUEST = `${GENERATED_DIRECTORY}/MdMeterPrerenderRequest.g.cs`;
const PROGRESS_INDICATOR = `${GENERATED_DIRECTORY}/MdProgressIndicator.g.cs`;
const PROGRESS_INDICATOR_REQUEST = `${GENERATED_DIRECTORY}/MdProgressIndicatorPrerenderRequest.g.cs`;
const SKELETON = `${GENERATED_DIRECTORY}/MdSkeleton.g.cs`;
const SKELETON_REQUEST = `${GENERATED_DIRECTORY}/MdSkeletonPrerenderRequest.g.cs`;
const STATUS_DOT = `${GENERATED_DIRECTORY}/MdStatusDot.g.cs`;
const STATUS_DOT_REQUEST = `${GENERATED_DIRECTORY}/MdStatusDotPrerenderRequest.g.cs`;
const FAB = `${GENERATED_DIRECTORY}/MdFab.g.cs`;
const FAB_REQUEST = `${GENERATED_DIRECTORY}/MdFabPrerenderRequest.g.cs`;
const ICON_BUTTON = `${GENERATED_DIRECTORY}/MdIconButton.g.cs`;
const ICON_BUTTON_REQUEST = `${GENERATED_DIRECTORY}/MdIconButtonPrerenderRequest.g.cs`;
const SPLIT_BUTTON = `${GENERATED_DIRECTORY}/MdSplitButton.g.cs`;
const SPLIT_BUTTON_REQUEST = `${GENERATED_DIRECTORY}/MdSplitButtonPrerenderRequest.g.cs`;
const SEGMENTED_BUTTON = `${GENERATED_DIRECTORY}/MdSegmentedButton.g.cs`;
const SEGMENTED_BUTTON_REQUEST = `${GENERATED_DIRECTORY}/MdSegmentedButtonPrerenderRequest.g.cs`;
const SEGMENTED_SET = `${GENERATED_DIRECTORY}/MdSegmentedButtonSet.g.cs`;
const SEGMENTED_SET_REQUEST = `${GENERATED_DIRECTORY}/MdSegmentedButtonSetPrerenderRequest.g.cs`;
const REAL_OUTPUT = [
  `${GENERATED_DIRECTORY}/MdAccordion.g.cs`, `${GENERATED_DIRECTORY}/MdAccordionItem.g.cs`,
  `${GENERATED_DIRECTORY}/MdAppBar.g.cs`, `${GENERATED_DIRECTORY}/MdAreaChart.g.cs`,
  `${GENERATED_DIRECTORY}/MdAutocomplete.g.cs`,
  AVATAR, AVATAR_REQUEST, BADGE, BADGE_REQUEST, `${GENERATED_DIRECTORY}/MdBarChart.g.cs`, `${GENERATED_DIRECTORY}/MdBottomSheet.g.cs`,
  `${GENERATED_DIRECTORY}/MdBreadcrumbItem.g.cs`, `${GENERATED_DIRECTORY}/MdBreadcrumbs.g.cs`,
  BUTTON, BUTTON_REQUEST, BUTTON_GROUP, BUTTON_GROUP_REQUEST,
  `${GENERATED_DIRECTORY}/MdCard.g.cs`, CHECKBOX, CHECKBOX_REQUEST, CHIP, CHIP_REQUEST,
  `${GENERATED_DIRECTORY}/MdColorPicker.g.cs`,
  `${GENERATED_DIRECTORY}/MdDatePicker.g.cs`, `${GENERATED_DIRECTORY}/MdDialog.g.cs`, DIVIDER, DIVIDER_REQUEST, FAB, FAB_REQUEST, `${GENERATED_DIRECTORY}/MdFabMenu.g.cs`, `${GENERATED_DIRECTORY}/MdFabMenuItem.g.cs`, ICON_BUTTON, ICON_BUTTON_REQUEST,
  `${GENERATED_DIRECTORY}/MdLineChart.g.cs`, `${GENERATED_DIRECTORY}/MdList.g.cs`, `${GENERATED_DIRECTORY}/MdListItem.g.cs`, `${GENERATED_DIRECTORY}/MdListItemPrerenderRequest.g.cs`,
  LOADING_INDICATOR, LOADING_INDICATOR_REQUEST, `${GENERATED_DIRECTORY}/MdMenu.g.cs`, `${GENERATED_DIRECTORY}/MdMenuItem.g.cs`, `${GENERATED_DIRECTORY}/MdMenuItemGroup.g.cs`, METER, METER_REQUEST, `${GENERATED_DIRECTORY}/MdMultiSelect.g.cs`,
  `${GENERATED_DIRECTORY}/MdNavigationBar.g.cs`,
  `${GENERATED_DIRECTORY}/MdNavigationRail.g.cs`, `${GENERATED_DIRECTORY}/MdNavigationRailTab.g.cs`, `${GENERATED_DIRECTORY}/MdNavigationTab.g.cs`,
  `${GENERATED_DIRECTORY}/MdNumberField.g.cs`, `${GENERATED_DIRECTORY}/MdOrganizationChart.g.cs`, `${GENERATED_DIRECTORY}/MdOtpField.g.cs`, `${GENERATED_DIRECTORY}/MdPieChart.g.cs`, PROGRESS_INDICATOR, PROGRESS_INDICATOR_REQUEST,
  `${GENERATED_DIRECTORY}/MdRadio.g.cs`, `${GENERATED_DIRECTORY}/MdRating.g.cs`, `${GENERATED_DIRECTORY}/MdSearch.g.cs`, SEGMENTED_BUTTON, SEGMENTED_BUTTON_REQUEST, SEGMENTED_SET, SEGMENTED_SET_REQUEST,
  SELECT, SELECT_REQUEST, SELECT_OPTION, SELECT_OPTION_REQUEST, `${GENERATED_DIRECTORY}/MdSideSheet.g.cs`, SKELETON, SKELETON_REQUEST, `${GENERATED_DIRECTORY}/MdSlider.g.cs`, `${GENERATED_DIRECTORY}/MdSnackbar.g.cs`, `${GENERATED_DIRECTORY}/MdSparkline.g.cs`, SPLIT_BUTTON, SPLIT_BUTTON_REQUEST,
  STATUS_DOT, STATUS_DOT_REQUEST, `${GENERATED_DIRECTORY}/MdStep.g.cs`, `${GENERATED_DIRECTORY}/MdStepper.g.cs`, `${GENERATED_DIRECTORY}/MdSubMenuItem.g.cs`, `${GENERATED_DIRECTORY}/MdSwitch.g.cs`, `${GENERATED_DIRECTORY}/MdTab.g.cs`, `${GENERATED_DIRECTORY}/MdTabPrerenderRequest.g.cs`,
  `${GENERATED_DIRECTORY}/MdTabPanel.g.cs`, `${GENERATED_DIRECTORY}/MdTabPanels.g.cs`,
  `${GENERATED_DIRECTORY}/MdTable.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableBody.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableCell.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableContainer.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableExpandToggle.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableFoot.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableHead.g.cs`,
  `${GENERATED_DIRECTORY}/MdTablePagination.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableRow.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableSortLabel.g.cs`,
  `${GENERATED_DIRECTORY}/MdTableToolbar.g.cs`,
  `${GENERATED_DIRECTORY}/MdTabs.g.cs`, `${GENERATED_DIRECTORY}/MdTabsPrerenderRequest.g.cs`, TEXT_FIELD, TEXT_FIELD_REQUEST,
  `${GENERATED_DIRECTORY}/MdTimePicker.g.cs`, `${GENERATED_DIRECTORY}/MdToolbar.g.cs`, `${GENERATED_DIRECTORY}/MdTooltip.g.cs`, `${GENERATED_DIRECTORY}/MdTransferList.g.cs`, METADATA_TABLE, SSR_METADATA_TABLE,
];
const FIXTURE_CS = `${GENERATED_DIRECTORY}/MdFixture.g.cs`;
const FIXTURE_REQUEST = `${GENERATED_DIRECTORY}/MdFixturePrerenderRequest.g.cs`;

// ---------------------------------------------------------------- fixtures

const prop = (name, extra = {}) => ({
  name, type: "string", original: "string", values: [{ type: "string", value: null }],
  nullable: false, default: "''", mutable: false, docs: "", deprecation: null, ...extra,
});
const literals = (name, values, extra = {}) => prop(name, {
  type: values.map((value) => JSON.stringify(value)).join(" | "),
  original: values.map((value) => `'${value}'`).join(" | "),
  values: values.map((value) => ({ type: "string", value })),
  default: `'${values[0]}'`,
  ...extra,
});
const event = (name, extra = {}) => ({
  name, detail: "string", original: "string", bubbles: true, composed: true, cancelable: true, docs: "", deprecation: null, ...extra,
});
const kind = (tag, extra = {}) => ({ tag, docs: "", subComponentOf: null, deprecation: null, props: [], events: [], methods: [], slots: [], ...extra });

function documents() {
  return {
    metadata: {
      components: [
        kind("md-fixture", {
          docs: "A fixture.",
          props: [prop("label"), prop("value", { mutable: true })],
          events: [event("mdInput"), event("mdChange")],
          methods: [{ name: "setFocus" }],
          slots: [{ name: "leading-icon", docs: "" }],
        }),
        kind("md-other", { props: [prop("tone")] }),
      ],
    },
    binding: { bindings: { "md-fixture": { property: "value", event: "mdInput", source: "fixture" } } },
    helpers: { components: [] },
    components: {
      "md-fixture.json": {
        mode: "shell",
        base: "MdInputBase",
        properties: { value: { class: "bound" } },
        events: { mdInput: { class: "value", cancel: "none" }, mdChange: { class: "command", cancel: "none" } },
        slots: { "leading-icon": { parameter: "LeadingIcon" } },
        methods: { setFocus: { deferred: "Story 4.2" } },
      },
    },
  };
}

const fixture = (docs) => docs.components["md-fixture.json"];
const component = (docs, tag = "md-fixture") => docs.metadata.components.find((each) => each.tag === tag);
const texts = (result) => result.problems.map((problem) => problem.text).join("\n");

function run(mutate = () => {}, entries = registry) {
  const docs = documents();
  mutate(docs);
  return buildFromDocuments({ ...docs, registry: entries });
}

function assertReports(result, id, subject, detail) {
  assert.ok(
    result.problems.some((problem) => problem.id === id && problem.text.includes(subject) && (!detail || detail.test(problem.text))),
    `expected ${id} naming ${subject}${detail ? ` matching ${detail}` : ""}; got:\n${texts(result)}`,
  );
  assert.deepEqual(result.outputs, []);
}

function assertTool(result, pattern) {
  assert.ok(result.problems.length > 0, "expected a problem");
  assert.ok(result.problems.some((problem) => problem.id === null && pattern.test(problem.text)), `expected a tool error matching ${pattern}; got:\n${texts(result)}`);
  assert.deepEqual(result.outputs, []);
}

function output(result, path) {
  assert.deepEqual(result.problems, [], texts(result));
  const entry = result.outputs.find(([each]) => each === path);
  assert.ok(entry, `no output ${path}`);
  return entry[1];
}

// A temp package root holding the generator, the registry, the metadata, and the overrides.
function tempRoot(t, { metadata = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "awc-generator-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(realRoot, "generator"), join(root, "generator"), { recursive: true });
  cpSync(join(realRoot, "diagnostics.json"), join(root, "diagnostics.json"));
  if (metadata) {
    mkdirSync(join(root, "metadata"));
    cpSync(join(realRoot, METADATA_FILE), join(root, METADATA_FILE));
  }
  return root;
}

const cli = (root, ...args) => spawnSync(process.execPath, [join(root, "generator/generate.mjs"), ...args], { encoding: "utf8" });

// ---------------------------------------------------------------- real inputs

test("the real inputs load clean, and the committed outputs equal a fresh emission (Build, up to date)", () => {
  const before = REAL_OUTPUT.map((path) => statSync(join(realRoot, path)).mtimeMs);
  const result = generate({ root: realRoot, check: true });
  assert.deepEqual(result.problems.map((problem) => problem.text), []);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.written, []);
  assert.deepEqual(REAL_OUTPUT.map((path) => statSync(join(realRoot, path)).mtimeMs), before);
});

test("Generate: the Razor controls, prerender requests and metadata match a fresh emission", (t) => {
  const root = tempRoot(t);
  const first = generate({ root });
  assert.deepEqual(first.problems, []);
  assert.deepEqual(first.written, REAL_OUTPUT);
  for (const path of REAL_OUTPUT) {
    assert.equal(readFileSync(join(root, path), "utf8"), readFileSync(join(realRoot, path), "utf8"), `${path} differs from a fresh emission`);
  }
  const bytes = REAL_OUTPUT.map((path) => readFileSync(join(root, path)));
  const second = generate({ root });
  assert.deepEqual(second.written, []);
  assert.deepEqual(REAL_OUTPUT.map((path) => readFileSync(join(root, path))), bytes);
  assert.deepEqual(generate({ root, check: true }), { problems: [], stale: [], written: [], removed: [] });
});

for (const [tag, wrapper] of [["awc-area-chart", "MdAreaChart"], ["awc-bar-chart", "MdBarChart"]]) {
  test(`${tag} accepts only the reviewed category-series alias and preserves legacy output`, () => {
    const metadata = JSON.parse(readFileSync(join(realRoot, METADATA_FILE), "utf8"));
    const series = metadata.components.find((each) => each.tag === tag).props.find((each) => each.name === "series");
    assert.deepEqual([series.original, series.type, series.attribute], ["MdChartSeriesData[]", "MdChartSeries[]", null]);
    const buildSeries = (changes = {}, target = tag) => buildFromDocuments({
      metadata: { components: [kind(target, { props: [{ ...series, ...changes }] })] },
      binding: { bindings: {} },
      helpers: { components: [] },
      components: { [`${target}.json`]: { mode: "shell", base: "MdComponentBase", prerender: false } },
      registry,
    });
    const path = `${GENERATED_DIRECTORY}/${wrapper}.g.cs`;
    const cs = output(buildSeries(), path);
    assert.match(cs, /public global::System.Collections.Generic.IReadOnlyList<global::Awc.Blazor.Components.MdChartSeries> Series \{ get; set; \} = \[\];/);
    assert.ok(cs.includes('json.WriteString("series", global::Awc.Blazor.Internal.Components.ChartDataWire.WriteCategorySeries(Series));'));
    assert.equal(output(buildSeries({ original: "MdChartSeries[]" }), path), cs);

    for (const changes of [
      { original: "UnreviewedSeries[]" },
      { type: "UnreviewedSeries[]", values: [{ type: "UnreviewedSeries[]", value: null }] },
      { attribute: "series" },
      { name: "unreviewedSeries" },
    ]) {
      assertReports(buildSeries(changes), "AWC4001", `${tag}.${changes.name ?? "series"}`, /outside the mapping rules/);
    }
    assertReports(buildSeries({}, "awc-line-chart"), "AWC4001", "awc-line-chart.series", /outside the mapping rules/);
  });
}

test("the binding seed is valid against the metadata and covers Angular's accessors", () => {
  const binding = JSON.parse(readFileSync(join(realRoot, BINDING_FILE), "utf8"));
  const metadata = JSON.parse(readFileSync(join(realRoot, METADATA_FILE), "utf8"));
  const result = buildFromDocuments({ metadata, binding, helpers: { components: [] }, components: {}, registry });
  assert.deepEqual(result.problems.map((problem) => problem.text), []);
  assert.deepEqual(Object.keys(binding.bindings).sort(), [
    "awc-accordion", "awc-autocomplete", "awc-checkbox", "awc-color-picker", "awc-date-picker", "awc-multi-select", "awc-number-field", "awc-otp-field",
    "awc-radio", "awc-rating", "awc-search", "awc-segmented-button-set", "awc-select", "awc-slider", "awc-stepper", "awc-switch", "awc-tabs", "awc-text-field", "awc-time-picker", "awc-transfer-list",
  ]);
  assert.deepEqual(binding.bindings["awc-switch"], { property: "selected", event: "mdChange", source: "angular switch-value-accessor.ts" });
  assert.deepEqual(binding.bindings["awc-radio"].property, "checked");
  assert.deepEqual(binding.bindings["awc-text-field"], { property: "value", event: "mdInput", source: "stencil.config.ts valueAccessorConfigs type text" });
});

test("the committed MdTextField.g.cs carries the do-not-edit header, the base clause, and the immutable list", () => {
  const cs = readFileSync(join(realRoot, TEXT_FIELD), "utf8");
  assert.ok(cs.startsWith(`// <auto-generated> Do not edit. Regenerate with \`${COMMAND}\`. </auto-generated>\n#nullable enable\nnamespace Awc.Blazor.Components;\n`));
  assert.ok(cs.includes("public sealed partial class MdTextField : global::Awc.Blazor.Components.MdInputBase<string>"));
  assert.ok(cs.includes("    private static readonly string[] ImmutableParameterNames = [];\n"));
  assert.ok(cs.includes("internal override global::System.Collections.Generic.IReadOnlyList<string> ImmutableParameters => ImmutableParameterNames;"));
  assert.ok(!cs.includes("ImmutableParameterValue"), "the reader is emitted only for immutable parameters");
  const ts = readFileSync(join(realRoot, METADATA_TABLE), "utf8");
  assert.ok(ts.includes("    falsy: {\n      clearable: false,\n      inputAriaAutocomplete: \"\",\n"));
});

test("MdAvatar projects every supported property and both image notifications", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const avatar = result.kinds.find(({ tag }) => tag === "awc-avatar");
  assert.equal(avatar.support, "server-prerender");
  assert.equal(avatar.experimental, undefined);
  assert.deepEqual(avatar.reserved.declarations, ["--_avatar-size-from-prop"]);
  assert.deepEqual(avatar.presentation.properties.map(({ core }) => core), [
    "alt", "colorFromName", "crossorigin", "density", "initials", "label",
    "loading", "name", "shape", "size", "src",
  ]);
  assert.deepEqual(avatar.events.map(({ core, class: type, frequency }) => [core, type, frequency]), [
    ["mdError", "notification", "every"], ["mdLoad", "notification", "every"],
  ]);
  assert.deepEqual(avatar.slots, []);
  assert.ok(avatar.deferred.some(({ kind, core }) => kind === "slot" && core === ""));
  const cs = output(result, AVATAR);
  assert.match(cs, /public string Size .* = "medium";/);
  assert.match(cs, /EventCallback<.*MdAvatarErrorEventArgs> OnMdError/);
  assert.match(cs, /EventCallback<.*MdAvatarLoadEventArgs> OnMdLoad/);
  assert.equal(cs.match(/public required string Src/g)?.length, 2);
});

test("MdBadge projects the six Core properties and defers the icon slot", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const badge = result.kinds.find(({ tag }) => tag === "awc-badge");
  assert.equal(badge.support, "server-prerender");
  assert.equal(badge.experimental, undefined);
  assert.deepEqual(badge.presentation.properties.map(({ core }) => core), [
    "density", "icon", "max", "shape", "value", "variant",
  ]);
  assert.deepEqual(badge.events, []);
  assert.deepEqual(badge.methods, []);
  assert.deepEqual(badge.slots, []);
  assert.ok(badge.deferred.some(({ kind, core }) => kind === "slot" && core === "icon"));
  const cs = output(result, BADGE);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public double Max .* = 999;/);
  assert.match(cs, /MdBadgeShape Shape .*MdBadgeShape.Rect;/);
  assert.match(cs, /MdBadgeVariant Variant .*MdBadgeVariant.Large;/);
  assert.doesNotMatch(cs, /EventCallback|IconContent/);
});

test("MdDivider projects four Core booleans and reserves Core separator semantics", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const divider = result.kinds.find(({ tag }) => tag === "awc-divider");
  assert.equal(divider.support, "server-prerender");
  assert.equal(divider.experimental, undefined);
  assert.deepEqual(divider.presentation.properties.map(({ core, mapped }) => [core, mapped.kind]), [
    ["inset", "bool"], ["insetEnd", "bool"], ["insetStart", "bool"], ["vertical", "bool"],
  ]);
  assert.deepEqual(divider.reserved.attributes.slice(0, 6), [
    "inset", "inset-end", "inset-start", "vertical", "role", "aria-orientation",
  ]);
  assert.deepEqual([divider.events, divider.methods, divider.slots, divider.deferred], [[], [], [], []]);
  assert.doesNotMatch(output(result, DIVIDER), /Experimental/);
});

test("MdLoadingIndicator projects Core properties and reserves indeterminate progressbar semantics", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const indicator = result.kinds.find(({ tag }) => tag === "awc-loading-indicator");
  assert.equal(indicator.support, "server-prerender");
  assert.equal(indicator.experimental, undefined);
  assert.deepEqual(indicator.presentation.properties.map(({ core }) => core), ["density", "label", "variant"]);
  assert.deepEqual(indicator.reserved.attributes.slice(0, 8), [
    "density", "label", "variant", "role", "aria-label", "aria-labelledby", "aria-live", "aria-valuenow",
  ]);
  assert.deepEqual([indicator.events, indicator.methods, indicator.slots, indicator.deferred], [[], [], [], []]);
  const cs = output(result, LOADING_INDICATOR);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public int Density /);
  assert.match(cs, /whitespace-only label uses Loading/);
  assert.match(cs, /public string Label .* = "Loading";/);
  assert.match(cs, /public global::Awc\.Blazor\.Components\.MdLoadingIndicatorVariant Variant .*MdLoadingIndicatorVariant\.Uncontained;/);
});

test("MdProgressIndicator emits the full interactive property set and parameterless completion", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const progress = result.kinds.find(({ tag }) => tag === "awc-progress-indicator");
  assert.equal(progress.support, "server-prerender");
  assert.equal(progress.experimental, undefined);
  assert.deepEqual(progress.presentation.properties.map(({ core }) => core), [
    "complete", "density", "fourColor", "indeterminate", "label", "max", "size", "thickness",
    "value", "variant", "wave", "waveAmplitude", "waveLength", "waveSpeed",
  ]);
  assert.deepEqual(progress.events.map(({ core, callback, args, class: eventClass, cancel }) =>
    [core, callback, args, eventClass, cancel]), [["mdComplete", "OnComplete", null, "command", "none"]]);
  const cs = output(result, PROGRESS_INDICATOR);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public int Density /);
  assert.match(cs, /EventCallback OnComplete /);
  assert.match(cs, /MdProgressIndicatorVariant Variant .*MdProgressIndicatorVariant\.Linear;/);
});

test("MdChip defaults to native selection and emits the managed selection proposal contract", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const chip = result.kinds.find(({ tag }) => tag === "awc-chip");
  assert.equal(chip.support, "server-prerender");
  assert.equal(chip.experimental, undefined);
  assert.equal(chip.events.find(event => event.core === "mdRemove").cancel, "always");
  const cs = output(result, CHIP);
  assert.match(cs, /public bool\? Selected \{ get; set; \}\n/);
  assert.match(cs, /else json\.WriteNull\("selected"\);/);
  assert.match(cs, /public required bool Selected \{ get; init; \}/);
  assert.match(cs, /Material Symbols icon name shown when the chip has no remove affordance/);
});

test("MdFab emits all Core properties, a supported wrapper and a typed empty activation payload", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  const cs = output(result, FAB);
  const ts = output(result, METADATA_TABLE);
  const fab = result.kinds.find(({ tag }) => tag === "awc-fab");
  assert.equal(fab.support, "server-prerender");
  assert.equal(fab.experimental, undefined);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public sealed partial class MdFab : global::Awc.Blazor.Components.MdComponentBase/);
  assert.match(cs, /public int Density /);
  assert.match(cs, /public bool\? Extended /);
  assert.match(cs, /public global::Awc.Blazor.Components.MdFabSize Size /);
  assert.match(cs, /public global::Awc.Blazor.Components.MdFabVariant Variant /);
  assert.match(cs, /EventCallback<global::Awc.Blazor.Components.MdFabClickEventArgs> OnMdClick /);
  assert.match(cs, /public sealed class MdFabClickEventArgs : global::System.EventArgs\n\{\n\}/);
  assert.deepEqual(fab.presentation.properties.map(({ core }) => core), [
    "density", "disabled", "extended", "icon", "label", "lowered", "ripple", "size", "softDisabled", "variant",
  ]);
  assert.match(cs, /else json.WriteNull\("extended"\);/);
  assert.deepEqual(fab.deferred.map(({ kind, core }) => [kind, core]), [["slot", "icon"], ["method", "setMenuIcon"]]);
  assert.ok(fab.deferred.every(({ reason }) => reason.length > 0));
  assert.match(ts, /"awc-fab": \{\n    mode: "shell",\n    binding: null,/);
  assert.doesNotMatch(ts, /AWC1110/);
  assert.match(ts, /mdClick: \{ class: "command", bubbles: true, composed: true, cancel: "snapshot" \}/);
  for (const attr of ["aria-label", "aria-labelledby", "aria-disabled", "role", "tabindex"]) {
    assert.ok(fab.reserved.attributes.includes(attr), attr);
  }
  assert.deepEqual(fab.reserved.declarations, ["--_fab-label-w"]);
  assert.ok(result.kinds.every(({ tag }) => tag !== "awc-ripple"));
});

test("MdButtonGroup emits the typed selection command and leaves accessible names to consumers", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  const cs = output(result, BUTTON_GROUP);
  const group = result.kinds.find(({ tag }) => tag === "awc-button-group");
  assert.equal(group.support, "server-prerender");
  assert.equal(group.experimental, undefined);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /EventCallback<global::Awc.Blazor.Components.MdButtonGroupSelectionChangeEventArgs> OnMdSelectionChange/);
  assert.deepEqual(group.events[0].members.map(({ name, csharp }) => [name, csharp]), [
    ["Values", "string[]"], ["Added", "string[]"], ["Removed", "string[]"],
  ]);
  assert.deepEqual(group.presentation.properties.map(({ core }) => core), [
    "density", "fullWidth", "required", "selectionMode", "shape", "size", "variant",
  ]);
  assert.deepEqual(group.presentation.slots, []);
  for (const attr of ["aria-label", "aria-labelledby", "aria-describedby"]) {
    assert.ok(!group.reserved.attributes.includes(attr), attr);
  }
  for (const attr of ["role", "tabindex", "aria-orientation"]) {
    assert.ok(group.reserved.attributes.includes(attr), attr);
  }
});

test("experimental is an optional single diagnostic ID and is preserved verbatim", () => {
  const result = run((docs) => { fixture(docs).experimental = "AWC1234"; });
  assert.match(output(result, FIXTURE_CS), /Experimental\("AWC1234"\)/);
  assert.doesNotMatch(output(run(), FIXTURE_CS), /Experimental/);
  assertTool(run((docs) => { fixture(docs).experimental = ["AWC1110"]; }), /experimental: must be a string/);
  assertTool(run((docs) => { fixture(docs).experimental = "1110"; }), /experimental: .* does not match/);
});

test("segmented selection has one array binding and a registration-only member with parent-owned selection", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  const parent = result.kinds.find(({ tag }) => tag === "awc-segmented-button-set");
  assert.deepEqual(parent.binding, { property: "value", event: "mdChange", wire: "string-array" });
  assert.equal(parent.support, "server-prerender");
  assert.equal(parent.experimental, undefined);
  assert.deepEqual(parent.presentation.properties.map(({ core }) => core), ["density", "multiselect"]);
  const parentCs = output(result, SEGMENTED_SET);
  assert.doesNotMatch(parentCs, /Experimental/);
  assert.match(parentCs, /class MdSegmentedButtonSet : global::Awc.Blazor.Components.MdInputBase<string\[\]>/);
  assert.match(parentCs, /private partial string\[\] PrerenderValue\(\)/);
  assert.match(parentCs, /json\.WriteNumber\("density", Density\)/);
  assert.match(parentCs, /json\.WriteBoolean\("multiselect", Multiselect\)/);
  assert.doesNotMatch(parentCs, /json\.\w+\("value"/);
  assert.doesNotMatch(parentCs, /EventCallback|public string\[\]/);
  assert.match(output(result, SEGMENTED_SET_REQUEST), /public string\[\]\? Value/);

  const child = result.kinds.find(({ tag }) => tag === "awc-segmented-button");
  assert.deepEqual([child.mode, child.parent, child.discovery, child.binding, child.support],
    ["registration-only", "awc-segmented-button-set", "direct", null, "server-prerender"]);
  const parentOwned = ["segmentDensity", "segmentIndex", "segmentMultiselect", "segmentTotal", "selected"];
  assert.deepEqual(child.properties.filter(({ parameter }) => parameter === null), parentOwned.map(core =>
    ({ core, class: "parent-owned", parameter: null })));
  assert.deepEqual(child.properties.flatMap(({ parameter }) => parameter ? [parameter] : []),
    ["Density", "Disabled", "Icon", "Label", "NoCheckmark", "Ripple", "SoftDisabled", "Value"]);
  const childCs = output(result, SEGMENTED_BUTTON);
  assert.doesNotMatch(childCs, /Experimental/);
  assert.match(childCs, /class MdSegmentedButton : global::Microsoft.AspNetCore.Components.ComponentBase/);
  assert.doesNotMatch(childCs, /public .*\b(Selected|SegmentDensity|SegmentIndex|SegmentMultiselect|SegmentTotal|AriaLabel|OnMdSegmentClick)\b/);
  const ts = output(result, METADATA_TABLE);
  assert.match(ts, /binding: \{ property: "value", event: "mdChange", wire: "string-array" \}/);
  assert.match(ts, /selected: "parent-owned"/);
  assert.match(ts, /mdSegmentClick: \{ deferred: true \}/);
});

test("the segmented child reserves AriaLabel and requires an ownership class for mutable Selected", () => {
  const tag = "awc-segmented-button";
  const buildWithChild = (mutate) => {
    const inputs = loadInputs({ root: realRoot });
    mutate(inputs.metadata.components.find(component => component.tag === tag), inputs.overrides.components.get(tag));
    return build({ inputs, registry });
  };
  assertReports(buildWithChild(child => {
    child.props.push(prop("ariaLabel"));
  }), "AWC4006", "MdSegmentedButton.AriaLabel", /wrapper's accessible name/);
  assertReports(buildWithChild((_, override) => {
    override.properties.delete("selected");
  }), "AWC4002", "awc-segmented-button.selected");
});

test("binding maps only a plain string array, with optional null or undefined", () => {
  const array = (type) => prop("value", {
    type: `${type} | null`, values: [{ type, value: null }, { type: "null", value: null }],
    nullable: true, default: "null", mutable: true,
  });
  const fixtureBinding = (type) => run(docs => {
    component(docs).props[1] = array(type);
    component(docs).events[0].detail = "string[]";
  });
  assert.match(output(fixtureBinding("string[]"), FIXTURE_CS), /MdInputBase<string\[\]>/);
  assert.match(output(fixtureBinding("string[]"), METADATA_TABLE), /wire: "string-array"/);
  for (const type of ["number[]", "string[][]", "Array<string | number>"]) {
    assertReports(fixtureBinding(type), "AWC4001", "md-fixture.value");
  }
});

test("explicit host attributes are reserved once and validated", () => {
  const result = run((docs) => {
    component(docs).props[0].attribute = "label";
    fixture(docs).hostAttributes = ["role", "label"];
  });
  assert.match(output(result, METADATA_TABLE), /attributes: \["label", "role", "s-id",/);
  assertTool(run((docs) => { fixture(docs).hostAttributes = ["aria-*"]; }), /hostAttributes\[0\]: .*does not match/);
  assertTool(run((docs) => { fixture(docs).hostAttributes = ["role", "role"]; }), /hostAttributes\[1\]: "role" is listed twice/);
});

// Story 1.16 (AD-5): reserved attributes come from the metadata, classes follow Core's
// reserved(), and declarations are the override's hand list of Core's host declarations.
const list = (names) => `[${names.map((name) => JSON.stringify(name)).join(", ")}]`;
const reservedLines = ({ classes, attributes, declarations = [] }) =>
  `    reserved: {\n      classes: ${list(classes)},\n      attributes: ${list(attributes)},\n      declarations: ${list(declarations)},\n    },\n  },\n`;
const emittedKinds = () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems.map((problem) => problem.text), []);
  return result.kinds;
};
const prefixMatch = (names, token) => names.some((entry) => (entry.endsWith("*") ? token.startsWith(entry.slice(0, -1)) : token === entry));

// The inline properties a Core component writes through the style of its <Host> elements.
function hostDeclarationsInSource(source, followGetters = false) {
  const found = new Set();
  const getters = new Map();
  const checkedGetters = new Set();
  if (followGetters) {
    const ast = ts.createSourceFile("component.tsx", source, ts.ScriptTarget.Latest, true);
    ts.forEachChild(ast, function collectGetters(node) {
      if (ts.isGetAccessorDeclaration(node) && ts.isIdentifier(node.name) && node.body) {
        getters.set(node.name.text, node.body.getText(ast));
      }
      ts.forEachChild(node, collectGetters);
    });
  }

  function collectDeclarations(style) {
    for (const [, name] of style.matchAll(/['"](--[A-Za-z0-9_-]+|[a-z][a-z-]+)['"]\s*:/g)) found.add(name);
    for (const [, name] of style.matchAll(/[{,]\s*([a-z]+(?:[A-Z][a-z]+)+)\s*:/g)) {
      found.add(name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()));
    }

    for (const [, name] of style.matchAll(/\bthis\.([A-Za-z_$][\w$]*)/g)) {
      if (!getters.has(name) || checkedGetters.has(name)) continue;
      checkedGetters.add(name);
      collectDeclarations(getters.get(name));
    }
  }
  for (let start = source.indexOf("<Host"); start >= 0; start = source.indexOf("<Host", start + 1)) {
    let depth = 0;
    for (let index = start + "<Host".length; index < source.length; index++) {
      const char = source[index];
      if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0) break;
      if (depth === 0 && source.startsWith("style={", index + 1)) {
        let inner = 0;
        let end = index + "style=".length + 1;
        for (; end < source.length; end++) {
          if (source[end] === "{") inner++;
          else if (source[end] === "}" && --inner === 0) break;
        }
        const expression = source.slice(index + "style={".length + 1, end).trim();
        const initializer = /^[A-Za-z_$][\w$]*$/.test(expression)
          ? source.split("\n").map(line => line.trim()).find(line => line.startsWith("const " + expression + " = "))
          : undefined;
        collectDeclarations(initializer ?? expression);
        if (/^[A-Za-z_$][\w$]*$/.test(expression)) {
          for (const [, object, name] of source.matchAll(/\b([\w$]+)\[['"](--[A-Za-z0-9_-]+)['"]\]\s*=(?!=)/g)) {
            if (object === expression) found.add(name);
          }
        }
      }
    }
  }
  return [...found];
}

test("each emitted tag's reserved declarations match Core's inline host style writes", () => {
  for (const kind of emittedKinds()) {
    const source = readFileSync(join(realRoot, "..", "core", "src", "components", kind.tag, `${kind.tag}.tsx`), "utf8");
    const imperative = [...source.matchAll(/this\.el\.style\.(?:setProperty|removeProperty)\(['"]([A-Za-z0-9_-]+)['"]/g)]
      .map(([, name]) => name);
  // Non-frozen tables use the Core host for their height ratchet.
    if (kind.tag === "awc-table" && /const target = this\.frozenHeader[^;]+: this\.el;\s*const h [^;]+;\s*if \(h > 1\) target\.style\.minBlockSize/.test(source)) {
      imperative.push("min-block-size");
    }
    // MdMeter composes its host styles across getters. Keep the existing audit scope for other wrappers.
    const expected = [...new Set([...hostDeclarationsInSource(source, kind.tag === "awc-meter"), ...imperative])].sort();
    assert.deepEqual([...kind.reserved.declarations].sort(), expected, kind.tag);
  }
  assert.deepEqual(hostDeclarationsInSource("<Host class={{ a: true }} style={x ? { '--a-b': `${y}px`, \"--c\": 1 } : undefined}><div style={{ '--not-host': 1 }}></div></Host>"), ["--a-b", "--c"]);
});

test("each emitted tag's reserved classes match exactly what Core's reserved(token, tag) reserves", () => {
  for (const kind of emittedKinds()) {
    const derived = kind.tag.replace(/^awc-/, "md-");
    const host = { "awc-tooltip": "md-tooltip-wrapper", "awc-organization-chart": "md-org-chart" }[kind.tag] ?? derived;
    for (const token of ["hydrated", kind.tag, derived, host, `${host}--x`, `${kind.tag}--x`, "sc-awc-x", "sc-md-x", "sc-x", "md-other", "x"]) {
      assert.equal(prefixMatch(kind.reserved.classes, token), coreReserved(token, kind.tag), `${kind.tag}: ${token}`);
    }
  }
});

test("hostDeclarations is emitted as reserved declarations; a non-array, a non-property name, or a duplicate is a tool error", () => {
  const result = run((docs) => { fixture(docs).hostDeclarations = ["--md-fixture-gap", "outline-offset"]; });
  assert.ok(output(result, METADATA_TABLE).includes('      declarations: ["--md-fixture-gap", "outline-offset"],\n'));
  assert.ok(output(run(), METADATA_TABLE).includes("      declarations: [],\n"));
  assertTool(run((docs) => { fixture(docs).hostDeclarations = "--x"; }), /hostDeclarations: must be an array, not string/);
  assertTool(run((docs) => { fixture(docs).hostDeclarations = ["color: red"]; }), /hostDeclarations\[0\]: "color: red" does not match/);
  assertTool(run((docs) => { fixture(docs).hostDeclarations = ["--x", "--x"]; }), /hostDeclarations\[1\]: "--x" is listed twice/);
});

test("the committed table lists awc-text-field's reserved classes and attributes, equal to the metadata-derived sets", () => {
  const metadata = JSON.parse(readFileSync(join(realRoot, METADATA_FILE), "utf8"));
  const textField = metadata.components.find((each) => each.tag === "awc-text-field");
  const propAttributes = textField.props.map((each) => each.attribute).filter((name) => typeof name === "string");
  assert.ok(textField.props.some((each) => each.attribute === null), "formatter and parser have no attribute");
  const expected = {
    classes: ["hydrated", "md-text-field", "md-text-field--*", "sc-awc-*"],
    attributes: [...new Set(propAttributes), "s-id", "c-id", "slot", "data-awc-*", "on*"],
    declarations: ["--md-text-field-focus-border-width", "--md-text-field-focus-inset"],
  };
  const table = readFileSync(join(realRoot, METADATA_TABLE), "utf8");
  assert.ok(table.includes(reservedLines(expected)), "metadata.ts reserved differs from the metadata-derived lists");
  const listed = new Set(expected.attributes);
  assert.deepEqual(new Set(propAttributes.filter((name) => listed.has(name))), new Set(propAttributes), "every prop attribute is reserved");
  assert.ok(!listed.has("id") && !listed.has("class") && !listed.has("style"), "id, class, and style are consumer members");
});

test("reserved attributes are each prop attribute in metadata order, lowercased and listed once; a prop without one adds none", () => {
  const result = run((docs) => {
    component(docs).props[0].attribute = "label";
    component(docs).props[1].attribute = "value";
    component(docs).props.push(prop("caption", { attribute: null }), prop("tone", { attribute: "Tone" }), prop("slotName", { attribute: "slot" }));
  });
  assert.ok(output(result, METADATA_TABLE).includes(reservedLines({
    classes: ["hydrated", "md-fixture", "md-fixture--*", "sc-awc-*"],
    attributes: ["label", "value", "tone", "slot", "s-id", "c-id", "data-awc-*", "on*"],
  })));
  assert.ok(output(run(), METADATA_TABLE).includes('      attributes: ["s-id", "c-id", "slot", "data-awc-*", "on*"],\n'));
});

test("outputs are deterministic, LF only, with no timestamp, version, or diagnostic ID (fixture with empty docs)", () => {
  const empty = (docs) => {
    component(docs).docs = "";
    component(docs).events.push(event("mdClear", { detail: "void" }));
    fixture(docs).events.mdClear = { class: "command", cancel: "none" };
  };
  const first = run(empty);
  const second = run(empty);
  assert.deepEqual(first.problems, []);
  assert.deepEqual(first.outputs, second.outputs);
  assert.equal(first.outputs.length, 4);
  for (const [path, text] of first.outputs) {
    assert.ok(!text.includes("\r"));
    if (path !== SSR_METADATA_TABLE) assert.ok(text.includes(COMMAND));
    assert.ok(!/\b20\d\d-\d\d-\d\d\b/.test(text));
    assert.ok(!/\d+\.\d+\.\d+/.test(text), "no version strings");
    assert.ok(!/AWC[0-9]{4}/.test(text));
  }
});

// ---------------------------------------------------------------- emission rules

test("an MdInputBase kind emits its base, typed parameters, slots, callbacks, payloads, and literal maps in metadata order", () => {
  const result = run((docs) => {
    component(docs).props.push(
      prop("density", { type: "-1 | 0", original: "0 | -1", values: [{ type: "number", value: "-1" }, { type: "number", value: "0" }], default: "0" }),
      prop("clearable", { type: "\"external\" | boolean", original: "'external' | false", values: [{ type: "boolean", value: null }, { type: "string", value: "external" }], default: "false" }),
      prop("role", { type: "\"\" | \"combobox\"", original: "'' | 'combobox'", values: [{ type: '""', value: null }, { type: "string", value: "combobox" }] }),
      prop("width", { type: "number", original: "number", values: [{ type: "number", value: null }], default: "3" }),
      prop("rows", { type: "number | undefined", original: "number | undefined", values: [{ type: "number", value: null }, { type: "undefined", value: null }], nullable: true, default: null }),
    );
    fixture(docs).properties.rows = { type: "int?", reason: "a count" };
    component(docs).events.push(event("mdToggle", { detail: "{ visible: boolean; flags: Record<string, boolean>; }" }), event("mdClear", { detail: "void" }));
    Object.assign(fixture(docs).events, { mdToggle: { class: "notification", frequency: "latest", cancel: "none" }, mdClear: { class: "command", cancel: "none" } });
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("public sealed partial class MdFixture : global::Awc.Blazor.Components.MdInputBase<string>"));
  assert.ok(cs.includes("[global::Microsoft.AspNetCore.Components.Parameter] public string Label { get; set; } = \"\";"));
  assert.ok(cs.includes("public int Density { get; set; }\n"));
  assert.ok(cs.includes("<para>Core accepts 0, -1.</para>"));
  assert.ok(cs.includes("public global::Awc.Blazor.Components.MdFixtureClearable? Clearable { get; set; }\n"));
  assert.ok(cs.includes("null stands for Core's <c>false</c>."));
  assert.ok(cs.includes("public global::Awc.Blazor.Components.MdFixtureRole? Role { get; set; }\n"));
  assert.ok(cs.includes("public double Width { get; set; } = 3;"));
  assert.ok(cs.includes("public int? Rows { get; set; }\n"));
  assert.ok(cs.includes("public string? LeadingIcon { get; set; }"));
  assert.ok(cs.includes("EventCallback<global::Awc.Blazor.Components.MdFixtureInputEventArgs> OnMdInput { get; set; }"));
  assert.ok(cs.includes("public sealed class MdFixtureClearEventArgs : global::System.EventArgs\n{\n}"));
  assert.ok(cs.includes("public required bool Visible { get; init; }"));
  assert.ok(cs.includes("public required global::System.Collections.Generic.IReadOnlyDictionary<string, bool> Flags { get; init; }"));
  assert.ok(cs.includes("global::Awc.Blazor.Components.MdFixtureClearable.External => \"external\","));
  assert.ok(cs.includes("internal static object ToCoreLiteral(global::Awc.Blazor.Components.MdFixtureClearable? value) => value is { } member ? ToCoreLiteral(member) : false;"));
  assert.ok(cs.includes("internal static object ToCoreLiteral(global::Awc.Blazor.Components.MdFixtureRole? value) => value is { } member ? ToCoreLiteral(member) : \"\";"));
  assert.ok(!/Parameter\] public \S+ Value \{/.test(cs), "the bound property is inherited, not declared");
  assert.ok(!cs.includes("CaptureUnmatchedValues"), "form kinds inherit InputBase.AdditionalAttributes");
  const order = [" Label {", " Density {", " Clearable {", " Role {", " Width {", " Rows {", " LeadingIcon {", " OnMdInput {", " OnMdChange {", " OnMdToggle {", " OnMdClear {"]
    .map((name) => cs.indexOf(name));
  assert.ok(order.every((index, position) => index > 0 && (position === 0 || index > order[position - 1])), `metadata order: ${order}`);

  const ts = output(result, METADATA_TABLE);
  assert.ok(ts.includes('binding: { property: "value", event: "mdInput", wire: "string" },'));
  assert.ok(ts.includes('value: "bound",'));
  assert.ok(ts.includes("    falsy: {\n      clearable: false,\n      role: \"\",\n    },"));
  assert.ok(ts.includes('mdToggle: { class: "notification", frequency: "latest", bubbles: true, composed: true, cancel: "none" },'));
  assert.ok(ts.includes('"leading-icon": "LeadingIcon",'));
});

test("a nullable value type gets Core's false or 0 as its initializer", () => {
  const result = run((docs) => {
    component(docs).props.push(
      prop("flag", { type: "boolean | undefined", values: [{ type: "boolean", value: null }, { type: "undefined", value: null }], nullable: true, default: "false" }),
      prop("amount", { type: "number | undefined", values: [{ type: "number", value: null }, { type: "undefined", value: null }], nullable: true, default: "0" }),
      prop("limit", { type: "number | undefined", values: [{ type: "number", value: null }, { type: "undefined", value: null }], nullable: true, default: "0" }),
      prop("off", { type: "boolean", values: [{ type: "boolean", value: null }], default: "false" }),
    );
    fixture(docs).properties.limit = { type: "int?", reason: "a count" };
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("public bool? Flag { get; set; } = false;"));
  assert.ok(cs.includes("public double? Amount { get; set; } = 0;"));
  assert.ok(cs.includes("public int? Limit { get; set; } = 0;"));
  assert.ok(cs.includes("public bool Off { get; set; }\n"));
});

test("defaults outside the target type are unmapped: beyond Int32, non-finite, or not one of the literals", () => {
  assertReports(run((docs) => {
    component(docs).props.push(prop("delay", { type: "number", values: [{ type: "number", value: null }], default: "3000000000" }));
    fixture(docs).properties.delay = { type: "int", reason: "milliseconds" };
  }), "AWC4001", "md-fixture.delay", /does not fit int/);
  assertReports(run((docs) => {
    component(docs).props.push(prop("scale", { type: "number", values: [{ type: "number", value: null }], default: "1e999" }));
  }), "AWC4001", "md-fixture.scale", /finite/);
  assertReports(run((docs) => {
    component(docs).props.push(prop("density", { type: "-1 | 0", values: [{ type: "number", value: "-1" }, { type: "number", value: "0" }], default: "-9" }));
  }), "AWC4001", "md-fixture.density", /not one of the literals 0, -1/);
});

test("a bound property mapping to a string-literal enum emits that enum as TValue", () => {
  const result = run((docs) => {
    component(docs).props[1] = literals("value", ["filled", "outlined"], { mutable: true });
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("public sealed partial class MdFixture : global::Awc.Blazor.Components.MdInputBase<global::Awc.Blazor.Components.MdFixtureValue>"));
  assert.ok(cs.includes("public enum MdFixtureValue\n"));
  assert.ok(cs.includes("global::Awc.Blazor.Components.MdFixtureValue.Outlined => \"outlined\","));
  assert.ok(output(result, METADATA_TABLE).includes('wire: "string"'));
});

test("an MdComponentBase kind declares the single CaptureUnmatchedValues parameter and has no binding", () => {
  const result = run((docs) => {
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase" };
  });
  const cs = output(result, `${GENERATED_DIRECTORY}/MdOther.g.cs`);
  assert.ok(cs.includes("public sealed partial class MdOther : global::Awc.Blazor.Components.MdComponentBase"));
  assert.equal(cs.match(/CaptureUnmatchedValues = true/g).length, 1);
  assert.ok(output(result, METADATA_TABLE).includes('"md-other": {\n    mode: "shell",\n    binding: null,'));
});

test("deferred properties, slots, and events get no C#; deferred events are listed in the table as deferred", () => {
  const result = run((docs) => {
    component(docs).props.push(prop("formatter", { type: "((value: string) => string) | undefined", values: [{ type: "((value: string) => string)", value: null }, { type: "undefined", value: null }], nullable: true, mutable: true, default: null }));
    component(docs).slots.push({ name: "chips", docs: "" });
    component(docs).events.push(event("mdDrag", { detail: "MdFixtureDragDetail" }));
    fixture(docs).properties.formatter = { deferred: "function-valued" };
    fixture(docs).slots.chips = { deferred: "element content" };
    fixture(docs).events.mdDrag = { deferred: "named detail type" };
  });
  const cs = output(result, FIXTURE_CS);
  const ts = output(result, METADATA_TABLE);
  assert.ok(!cs.includes("Formatter") && !cs.includes("Chips") && !cs.includes("OnMdDrag") && !cs.includes("MdFixtureDragEventArgs"));
  assert.ok(!ts.includes("formatter") && !ts.includes("chips"));
  assert.ok(ts.includes("      mdDrag: { deferred: true },\n"));
});

test("an event detail override maps an unmappable detail to a declared C# type", () => {
  const result = run((docs) => {
    component(docs).events.find((each) => each.name === "mdChange").detail = "MdFixtureChangeDetail";
    fixture(docs).events.mdChange = { class: "command", cancel: "none", detail: "string", reason: "the detail's value member" };
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("public sealed class MdFixtureChangeEventArgs : global::System.EventArgs\n{\n    /// <summary>The <c>mdChange</c> event detail.</summary>\n    public required string Value { get; init; }\n}"));
  assertTool(run((docs) => { fixture(docs).events.mdChange = { class: "command", cancel: "none", detail: "string" }; }), /events\.mdChange: "detail" needs a "reason"/);
  assertTool(run((docs) => { fixture(docs).events.mdChange = { class: "command", cancel: "none", detail: "Date", reason: "x" }; }), /events\.mdChange\.detail: "Date" is not a supported C# type/);
  assertTool(run((docs) => { fixture(docs).events.mdChange = { class: "command", deferred: "x" }; }), /events\.mdChange: unknown key "class" \(allowed: deferred\)/);
});

test("deprecated Core members and components carry [Obsolete]", () => {
  const result = run((docs) => {
    component(docs).deprecation = "Use md-other.";
    component(docs).props[0].deprecation = "Use aria-label.";
    component(docs).events[1].deprecation = "";
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("[global::System.Obsolete(\"Use md-other.\")]\npublic sealed partial class MdFixture"));
  assert.ok(cs.includes("    [global::System.Obsolete(\"Use aria-label.\")]\n    [global::Microsoft.AspNetCore.Components.Parameter] public string Label"));
  assert.ok(cs.includes("    [global::System.Obsolete]\n    [global::Microsoft.AspNetCore.Components.Parameter] public global::Microsoft.AspNetCore.Components.EventCallback<global::Awc.Blazor.Components.MdFixtureChangeEventArgs> OnMdChange"));
});

test("a semantic property with parameter false has no parameter but stays in the table", () => {
  const result = run((docs) => {
    component(docs).props.push(prop("name"));
    fixture(docs).properties.name = { class: "semantic", owner: "forms", parameter: false };
  });
  assert.ok(!output(result, FIXTURE_CS).includes(" Name {"));
  assert.ok(output(result, METADATA_TABLE).includes('name: "semantic",'));
});

test("core-owned, parent-owned, and collection properties get no parameter and are listed with their class", () => {
  const result = run((docs) => {
    component(docs).props.push(prop("focused", { mutable: true }), prop("active", { mutable: true }), prop("options", { mutable: true }));
    Object.assign(fixture(docs).properties, { focused: { class: "core-owned" }, active: { class: "parent-owned" }, options: { class: "collection" } });
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(!cs.includes(" Focused {") && !cs.includes(" Active {") && !cs.includes(" Options {"));
  const ts = output(result, METADATA_TABLE);
  for (const line of ['focused: "core-owned",', 'active: "parent-owned",', 'options: "collection",']) assert.ok(ts.includes(line), line);
});

test("the immutable list and its reader are emitted from a fixture override", () => {
  const result = run((docs) => {
    fixture(docs).immutable = ["label"];
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("    private static readonly string[] ImmutableParameterNames = [\"Label\"];\n"));
  assert.ok(cs.includes("    internal override object? ImmutableParameterValue(string name) => name switch\n    {\n        \"Label\" => Label,\n"));

  assertReports(run((docs) => { fixture(docs).immutable = ["missing"]; }), "AWC4004", "md-fixture.missing");
  assertTool(run((docs) => { fixture(docs).immutable = ["value"]; }), /immutable entry "value" has no generated parameter/);
  assertTool(run((docs) => { fixture(docs).immutable = ["label", "label"]; }), /immutable\[1\]: "label" is listed twice/);
});

test("summaries come from the docs as XML: escaped, code as <c>, lists as <list>, paragraphs as <para>; or a fallback", () => {
  const result = run((docs) => {
    component(docs).props[0].docs = "Uses <b> & \"quotes\"\u2028next\u2029end\u0085done\r\nsecond line";
    component(docs).props.push(prop("mode", { docs: "Intro `a<b>` code.\n- one\n- two\n  continued\n\nSecond para." }));
    component(docs).docs = "<!-- llm:meta\ntag: md-fixture\n-->\n\nFirst paragraph.\n\nSecond paragraph.";
  });
  const cs = output(result, FIXTURE_CS);
  assert.ok(cs.includes("/// Uses &lt;b&gt; &amp; \"quotes\" next end done\n    /// second line\n"));
  assert.ok(!/[\u0085\u2028\u2029\r]/.test(cs));
  assert.ok(cs.includes([
    "    /// <summary>",
    "    /// <para>Intro <c>a&lt;b&gt;</c> code.</para>",
    "    /// <list type=\"bullet\">",
    "    /// <item><description>one</description></item>",
    "    /// <item><description>two continued</description></item>",
    "    /// </list>",
    "    /// <para>Second para.</para>",
    "    /// </summary>",
  ].join("\n")));
  assert.ok(cs.includes("/// <summary>First paragraph.</summary>\npublic sealed partial class MdFixture"));
  assert.ok(cs.includes("/// <summary>Text content for the <c>leading-icon</c> slot of <c>md-fixture</c>.</summary>"));
  assert.ok(cs.includes("/// <summary>Raised for the Core event <c>mdChange</c> of <c>md-fixture</c>.</summary>"));
  // Every public member carries a summary.
  const lines = cs.split("\n");
  lines.forEach((line, index) => {
    if (/^\s*(\[global::Microsoft\.AspNetCore\.Components\.Parameter[^\]]*\] )?public /.test(line) || /^    [A-Z][A-Za-z0-9]*,$/.test(line)) {
      assert.match(lines[index - 1], /<\/summary>$/, `no summary before: ${line}`);
    }
  });
});

test("doc comment removal is formatting: malformed and reassembled markup stays XML-escaped", () => {
  const cases = [
    ["Before <!-- first -->middle<!-- second --> after.", "Before middle after."],
    ["<!<!-- removed -->--retained-->", "&lt;!--retained--&gt;"],
    ["<!-- unfinished <b> & text", "&lt;!-- unfinished &lt;b&gt; &amp; text"],
    ["<!-->text", "&lt;!--&gt;text"],
    ["<!-- malformed --!><b>text</b>", "&lt;!-- malformed --!&gt;&lt;b&gt;text&lt;/b&gt;"],
    ["<scr<!-- removed -->ipt>&</script>", "&lt;script&gt;&amp;&lt;/script&gt;"],
    ["`<scr<!-- removed -->ipt>`", "<c>&lt;script&gt;</c>"],
    ['</summary><see cref="Injected"/>', '&lt;/summary&gt;&lt;see cref="Injected"/&gt;'],
  ];
  for (const [docs, expected] of cases) {
    const cs = output(run((input) => {
      component(input).docs = docs;
      component(input).props[0].docs = docs;
    }), FIXTURE_CS);
    assert.ok(cs.includes(`/// <summary>${expected}</summary>\npublic sealed partial class MdFixture`), docs);
    assert.ok(cs.includes(`    /// <summary>${expected}</summary>\n    [global::Microsoft.AspNetCore.Components.Parameter] public string Label`), docs);
  }
});

test("type mapping reads original to tell false from boolean", () => {
  const union = (original) => prop("mode", {
    type: "\"auto\" | boolean", original,
    values: [{ type: "boolean", value: null }, { type: "string", value: "auto" }],
  });
  assert.equal(mapPropertyType(union("'auto' | false"), "MdXMode").kind, "enum");
  assert.equal(mapPropertyType(union("'auto' | false"), "MdXMode").falsy, false);
  assert.ok(mapPropertyType(union("'auto' | boolean"), "MdXMode").error);
  assert.ok(mapPropertyType(prop("x", { type: "number | string", values: [{ type: "number", value: null }, { type: "string", value: null }] }), "E").error);
  assert.equal(mapPropertyType(prop("x", { values: [{ type: "string", value: null }, { type: "undefined", value: null }], nullable: true }), "E").csharp, "string?");
});

test("Core names that are Object prototype keys are looked up as data", () => {
  // No override entry: Object.prototype.constructor is not mistaken for one.
  assertReports(run((docs) => { component(docs).props.push(prop("constructor", { mutable: true })); }), "AWC4002", "md-fixture.constructor");
  const classified = run((docs) => {
    component(docs).props.push(prop("constructor", { mutable: true }), prop("__proto__"));
    fixture(docs).properties = JSON.parse('{ "value": { "class": "bound" }, "constructor": { "class": "consumer" }, "__proto__": { "deferred": "x" } }');
  });
  const cs = output(classified, FIXTURE_CS);
  assert.ok(cs.includes(" public string Constructor { get; set; }"));
  assert.ok(!cs.includes("Proto"));
  assertReports(run((docs) => { component(docs).props.push(prop("toString")); }), "AWC4006", "MdFixture.ToString", /hides a member/);
});

// ---------------------------------------------------------------- matrix rows

test("Unmapped: a prop type, a default, an event detail, a slot or method without an override (AWC4001), with a remedy for that kind", () => {
  assertReports(run((docs) => {
    component(docs).props.push(prop("bounds", { type: "number | string", original: "number | string", values: [{ type: "number", value: null }, { type: "string", value: null }] }));
  }), "AWC4001", "md-fixture.bounds", /give it a type with a reason, a class without a parameter .*, or defer it\]$/);
  const detail = run((docs) => { component(docs).events.find((each) => each.name === "mdChange").detail = "MdFixtureChangeDetail"; });
  assertReports(detail, "AWC4001", "md-fixture.mdChange", /give it a detail type with a reason, or defer it\]$/);
  assert.ok(!texts(detail).includes("class without a parameter"));
  assertReports(run((docs) => {
    component(docs).events.find((each) => each.name === "mdChange").detail = "{ when?: number; }";
  }), "AWC4001", "md-fixture.mdChange");
  assertReports(run((docs) => { delete fixture(docs).slots["leading-icon"]; }), "AWC4001", "md-fixture.leading-icon", /give it a parameter, or defer it\]$/);
  assertReports(run((docs) => { delete fixture(docs).methods.setFocus; }), "AWC4001", "md-fixture.setFocus", /defer it; generated methods arrive in Story 4\.2\]$/);
  assertReports(run((docs) => { component(docs).props[0].default = "computeDefault()"; }), "AWC4001", "md-fixture.label");
  const computed = run((docs) => {
    component(docs).props[0].default = "computeDefault()";
    fixture(docs).properties.label = { type: "string?", reason: "Core computes the default" };
  });
  assert.ok(output(computed, FIXTURE_CS).includes("public string? Label { get; set; }\n"));
  // An override type with a reason maps an otherwise unmapped prop.
  assert.deepEqual(run((docs) => {
    component(docs).props.push(prop("bounds", { type: "number | string", values: [{ type: "number", value: null }, { type: "string", value: null }], nullable: true, default: null }));
    fixture(docs).properties.bounds = { type: "string?", reason: "invariant strings" };
  }).problems, []);
});

test("Mutable, unclassified: a mutable prop with no class and no deferred (AWC4002)", () => {
  assertReports(run((docs) => { component(docs).props.push(prop("count", { mutable: true })); }), "AWC4002", "md-fixture.count");
  assertReports(run((docs) => {
    component(docs).props.push(prop("count", { mutable: true }));
    fixture(docs).properties.count = { type: "string", reason: "typed but not classified" };
  }), "AWC4002", "md-fixture.count");
  // A non-mutable prop with a mappable type and no entry is consumer.
  assert.ok(output(run(), METADATA_TABLE).includes('label: "consumer",'));
});

test("Event, unclassified: no class, a notification without frequency, a cancelable event without cancel (AWC4003)", () => {
  assertReports(run((docs) => { delete fixture(docs).events.mdChange; }), "AWC4003", "md-fixture.mdChange");
  assertReports(run((docs) => { fixture(docs).events.mdChange = { cancel: "none" }; }), "AWC4003", "md-fixture.mdChange");
  assertReports(run((docs) => { fixture(docs).events.mdChange = { class: "notification", cancel: "none" }; }), "AWC4003", "md-fixture.mdChange");
  assertReports(run((docs) => { fixture(docs).events.mdChange = { class: "command" }; }), "AWC4003", "md-fixture.mdChange");
  // A non-cancelable event needs no cancel policy.
  assert.deepEqual(run((docs) => {
    component(docs).events.find((each) => each.name === "mdChange").cancelable = false;
    fixture(docs).events.mdChange = { class: "command" };
  }).problems, []);
});

test("Stale override: an override naming a tag or member the metadata lacks (AWC4004)", () => {
  assertReports(run((docs) => { docs.components["md-missing.json"] = { mode: "shell", base: "MdComponentBase" }; }), "AWC4004", "md-missing");
  assertReports(run((docs) => { fixture(docs).properties.gone = { class: "consumer" }; }), "AWC4004", "md-fixture.gone");
  assertReports(run((docs) => { fixture(docs).events.mdGone = { class: "command", cancel: "none" }; }), "AWC4004", "md-fixture.mdGone");
  assertReports(run((docs) => { fixture(docs).slots.gone = { parameter: "Gone" }; }), "AWC4004", "md-fixture.gone");
  assertReports(run((docs) => { fixture(docs).methods.gone = { deferred: "x" }; }), "AWC4004", "md-fixture.gone");
  assertReports(run((docs) => { docs.binding.bindings["md-missing"] = { property: "value", event: "mdChange", source: "x" }; }), "AWC4004", "md-missing");
  assertReports(run((docs) => { docs.binding.bindings["md-other"] = { property: "checked", event: "mdChange", source: "x" }; }), "AWC4004", "md-other.checked");
  assertReports(run((docs) => { docs.binding.bindings["md-fixture"].event = "mdCommit"; }), "AWC4004", "md-fixture.mdCommit", /binding\.json event/);
  assertReports(run((docs) => {
    docs.components["md-other.json"] = { mode: "registration-only", base: "MdComponentBase", parent: "md-nowhere", discovery: "direct" };
  }), "AWC4004", "md-nowhere", /the parent of md-other/);
});

test("Mode: razor, discovery direct without registration-only, registration-only without parent (AWC4005)", () => {
  assertReports(run((docs) => { fixture(docs).mode = "razor"; }), "AWC4005", "md-fixture");
  assertReports(run((docs) => { fixture(docs).discovery = "direct"; }), "AWC4005", "md-fixture", /discovery direct requires mode registration-only/);
  assertReports(run((docs) => { fixture(docs).mode = "registration-only"; }), "AWC4005", "md-fixture", /registration-only requires a parent/);
  assertReports(run((docs) => { fixture(docs).mode = "inline"; }), "AWC4005", "md-fixture", /unknown mode/);
  // A shell kind declares neither parent nor discovery; a parent is never the kind itself and always the metadata subComponentOf.
  assertReports(run((docs) => { component(docs).subComponentOf = "md-other"; fixture(docs).parent = "md-other"; }), "AWC4005", "md-fixture", /a shell kind declares no parent or discovery/);
  assertReports(run((docs) => { fixture(docs).discovery = "descendant"; }), "AWC4005", "md-fixture", /a shell kind declares no parent or discovery/);
  assertReports(run((docs) => {
    docs.components["md-other.json"] = { mode: "registration-only", base: "MdComponentBase", parent: "md-other", discovery: "direct" };
  }), "AWC4005", "md-other", /its own parent/);
  assertReports(run((docs) => {
    docs.components["md-other.json"] = { mode: "registration-only", base: "MdComponentBase", parent: "md-fixture", discovery: "direct" };
  }), "AWC4005", "md-other", /parent md-fixture is not the metadata subComponentOf \(none\)/);
  // A valid registration-only kind emits a Razor declaration without Shell behavior.
  const valid = run((docs) => {
    component(docs, "md-other").subComponentOf = "md-fixture";
    docs.components["md-other.json"] = { mode: "registration-only", base: "MdComponentBase", parent: "md-fixture", discovery: "direct" };
  });
  assert.deepEqual(valid.problems, []);
  const child = output(valid, `${GENERATED_DIRECTORY}/MdOther.g.cs`);
  assert.match(child, /class MdOther : global::Microsoft.AspNetCore.Components.ComponentBase/);
  assert.doesNotMatch(child, /CaptureUnmatchedValues|override .*PrerenderRequest|ImmutableParameters/);
});

test("Collision: a slot equal to a Core property name, two generated members with one name, an inherited or reserved name (AWC4006)", () => {
  assertReports(run((docs) => { fixture(docs).slots["leading-icon"] = { parameter: "Label" }; }), "AWC4006", "MdFixture.Label", /equals a Core property name/);
  assertReports(run((docs) => { fixture(docs).slots["leading-icon"] = { parameter: "OnMdInput" }; }), "AWC4006", "MdFixture.OnMdInput");
  assertReports(run((docs) => { fixture(docs).slots["leading-icon"] = { parameter: "ValueChanged" }; }), "AWC4006", "MdFixture.ValueChanged", /hides a member of MdInputBase/);
  assertReports(run((docs) => { component(docs).props.push(prop("displayName")); }), "AWC4006", "MdFixture.DisplayName");
  assertReports(run((docs) => { component(docs).props.push(prop("mdFixture")); }), "AWC4006", "MdFixture.MdFixture", /the component's own name/);
  assertReports(run((docs) => {
    component(docs, "md-other").props.push(prop("additionalAttributes"));
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase" };
  }), "AWC4006", "MdOther.AdditionalAttributes");
  // ToCoreLiteral is reserved once enums are emitted; the immutable list field always is.
  assertReports(run((docs) => { component(docs).props.push(prop("toCoreLiteral"), literals("variant", ["filled", "outlined"])); }), "AWC4006", "MdFixture.ToCoreLiteral");
  assert.deepEqual(run((docs) => { component(docs).props.push(prop("toCoreLiteral")); }).problems, []);
  assertReports(run((docs) => { component(docs).props.push(prop("immutableParameterNames")); }), "AWC4006", "MdFixture.ImmutableParameterNames");
  // Generated type names: a hand-written type, a name generated for two kinds, duplicate literals or detail members.
  assertReports(run((docs) => {
    docs.metadata.components.push(kind("md-input-base"));
    docs.components["md-input-base.json"] = { mode: "shell", base: "MdComponentBase" };
  }), "AWC4006", "MdInputBase.MdInputBase", /hand-written type/);
  assertReports(run((docs) => {
    component(docs).props.push(literals("variant", ["filled", "outlined"]));
    docs.metadata.components.push(kind("md-fixture-variant"));
    docs.components["md-fixture-variant.json"] = { mode: "shell", base: "MdComponentBase" };
  }), "AWC4006", "MdFixtureVariant", /also generated for md-fixture/);
  assertReports(run((docs) => { component(docs).props.push(literals("grow", ["auto-grow", "autoGrow"])); }), "AWC4006", "MdFixtureGrow.AutoGrow", /two literals/);
  assertReports(run((docs) => {
    component(docs).events.find((each) => each.name === "mdChange").detail = "{ a_b: string; aB: string; }";
  }), "AWC4006", "MdFixtureChangeEventArgs.AB", /two members/);
});

test("Binding: bound vs binding.json, two bound, event classes, wire type, and non-input kinds (AWC4007)", () => {
  assertReports(run((docs) => { docs.binding.bindings["md-fixture"].property = "label"; }), "AWC4007", "md-fixture", /is not the binding\.json property label/);
  assertReports(run((docs) => { fixture(docs).properties.label = { class: "bound" }; }), "AWC4007", "md-fixture", /bound properties label, value/);
  assertReports(run((docs) => { fixture(docs).events.mdInput = { class: "command", cancel: "none" }; }), "AWC4007", "md-fixture", /has class command, not value/);
  assertReports(run((docs) => { fixture(docs).events.mdChange = { class: "value", cancel: "none" }; }), "AWC4007", "md-fixture", /value-class events mdInput, mdChange/);
  assertReports(run((docs) => { delete docs.binding.bindings["md-fixture"]; }), "AWC4007", "md-fixture", /no generator\/overrides\/binding\.json entry/);
  assertReports(run((docs) => { fixture(docs).properties.value = { class: "bound", type: "object", reason: "opaque" }; }), "AWC4007", "md-fixture", /has no wire type/);
  assertReports(run((docs) => { fixture(docs).base = "MdComponentBase"; }), "AWC4007", "md-fixture", /binding\.json has an entry, but the base is MdComponentBase/);
  assertReports(run((docs) => {
    component(docs, "md-other").events.push(event("mdChange"));
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase", events: { mdChange: { class: "value", cancel: "none" } } };
  }), "AWC4007", "md-other", /value-class events mdChange on an MdComponentBase kind/);
});

test("Many problems: every problem is reported in one run", () => {
  const result = run((docs) => {
    fixture(docs).mode = "razor";
    delete fixture(docs).events.mdChange;
    delete fixture(docs).methods.setFocus;
    fixture(docs).properties.gone = { class: "consumer" };
    component(docs).props.push(prop("count", { mutable: true }));
    fixture(docs).slots["leading-icon"] = { parameter: "Label" };
    docs.binding.bindings["md-fixture"].property = "label";
  });
  assert.deepEqual([...new Set(result.problems.map((problem) => problem.id))].sort(), ["AWC4001", "AWC4002", "AWC4003", "AWC4004", "AWC4005", "AWC4006", "AWC4007"]);
  assert.deepEqual(result.outputs, []);
  for (const problem of result.problems) {
    const entry = registry.find((each) => each.id === problem.id);
    assert.equal(entry.unit, "generator");
    assert.ok(problem.text.startsWith(`${entry.id}: `));
  }
});

test("Schema: an unknown key, a wrong JSON type, or a type without a reason is a tool error without an ID", () => {
  const schema = (mutate, pattern) => {
    const result = run(mutate);
    assert.ok(result.problems.every((problem) => problem.id === null), texts(result));
    assert.ok(result.problems.every((problem) => !/AWC[0-9]{4}/.test(problem.text)));
    assertTool(result, pattern);
  };
  schema((docs) => { fixture(docs).ssr = "full"; }, /md-fixture\.json: unknown key "ssr"/);
  schema((docs) => { fixture(docs).properties.label = { class: "consumer", extra: true }; }, /properties\.label: unknown key "extra"/);
  schema((docs) => { fixture(docs).properties = []; }, /properties: must be an object, not array/);
  schema((docs) => { fixture(docs).events.mdInput = { class: 1 }; }, /events\.mdInput\.class: must be a string, not number/);
  schema((docs) => { fixture(docs).properties.label = { type: "int" }; }, /properties\.label: "type" needs a "reason"/);
  schema((docs) => { fixture(docs).properties.label = { type: "dynamic", reason: "x" }; }, /is not a supported C# type/);
  schema((docs) => { fixture(docs).properties.label = { class: "consumer", deferred: "x" }; }, /unknown key "class" \(allowed: deferred\)/);
  schema((docs) => { fixture(docs).properties.label = { class: "consumer", owner: "forms" }; }, /properties\.label\.owner: applies only to class "semantic"/);
  schema((docs) => { fixture(docs).properties.label = { class: "consumer", parameter: false }; }, /properties\.label\.parameter: applies only to class "semantic"/);
  schema((docs) => { fixture(docs).properties.label = { class: "semantic" }; }, /class "semantic" needs an "owner"/);
  schema((docs) => { fixture(docs).events.mdChange = { class: "command", frequency: "every", cancel: "none" }; }, /events\.mdChange\.frequency: applies only to classes "notification" and "value"/);
  schema((docs) => { fixture(docs).slots["leading-icon"] = { parameter: "A", deferred: "x" }; }, /exactly one of "parameter" or "deferred"/);
  schema((docs) => { docs.binding.bindings["md-fixture"].extra = 1; }, /binding\.json: bindings\.md-fixture: unknown key "extra"/);
  schema((docs) => { docs.helpers.components = {}; }, /helper-components\.json: components: must be an array/);
  schema((docs) => { docs.components["Bad.json"] = docs.components["md-fixture.json"]; }, /components\/Bad\.json: the file name must be <tag>\.json/);
  schema((docs) => { component(docs).props.push(null); }, /awc-components\.json: md-fixture: props\[2\] must be an object with a string "name"/);
  schema((docs) => { component(docs).events.push({ detail: "string" }); }, /md-fixture: events\[2\] must be an object with a string "name"/);
});

test("other tool errors: a method given a parameter, a helper named like a generated component, a missing binding document or registry entry", () => {
  assertTool(run((docs) => { fixture(docs).methods.setFocus = { name: "FocusAsync" }; }), /methods\.setFocus: the component has no method transport/);
  assertTool(run((docs) => { docs.helpers.components = [{ name: "MdFixture", reason: "x" }]; }), /MdFixture is a generated component, not a helper/);
  const missing = run((docs) => { delete docs.binding; });
  assertTool(missing, /binding\.json: is missing/);
  assert.ok(!texts(missing).includes("AWC4007"), "no binding diagnostic cascades from a missing table");
  assertTool(run(() => {}, registry.filter((entry) => entry.name !== "UnmappedMember")), /diagnostics\.json has no generator diagnostic named UnmappedMember/);
});

// ---------------------------------------------------------------- Story 1.9: prerender request

const requestMembers = (record) => [...record.matchAll(/^    public (?!override )(\S+) (\w+) \{ get; init; \}(.*)$/gm)];
const builderLines = (cs, type) => {
  const match = new RegExp(`internal override global::Awc\\.Blazor\\.Prerendering\\.AwcPrerenderRequest CreatePrerenderRequest\\(\\) => new global::Awc\\.Blazor\\.Prerendering\\.${type}\\n    \\{\\n([\\s\\S]*?)\\n?    \\};\\n`).exec(cs);
  assert.ok(match, `no CreatePrerenderRequest building ${type}`);
  return match[1] === "" ? [] : match[1].split("\n");
};

test("Generate: the committed record has the bound value, then each Core-member parameter, then each slot parameter, with the parameters' types and defaults; the builder copies each", () => {
  const cs = readFileSync(join(realRoot, TEXT_FIELD), "utf8");
  const record = readFileSync(join(realRoot, TEXT_FIELD_REQUEST), "utf8");
  assert.ok(record.startsWith(`// <auto-generated> Do not edit. Regenerate with \`${COMMAND}\`. </auto-generated>\n#nullable enable\nnamespace Awc.Blazor.Prerendering;\n`));
  assert.ok(record.includes("\npublic sealed record MdTextFieldPrerenderRequest : global::Awc.Blazor.Prerendering.AwcPrerenderRequest\n{\n"));
  assert.ok(record.includes('    public override string Tag => "awc-text-field";\n'));
  // Each member's summary identifies the parameter it copies.
  for (const line of [
    '    /// <summary>The bound <c>Value</c> as <c>MdTextField</c> shows it.</summary>\n    public string Value ',
    '    /// <summary>The <see cref="global::Awc.Blazor.Components.MdTextField.Label"/> parameter.</summary>\n    public string Label ',
    '    /// <summary>The <see cref="global::Awc.Blazor.Components.MdTextField.LeadingIcon"/> parameter: the <c>leading-icon</c> slot.</summary>\n    public string? LeadingIcon ',
  ]) assert.ok(record.includes(line), line);

  // Every non-event parameter of MdTextField, in declaration (metadata) order, after Value.
  const parameters = [...cs.matchAll(/^    \[global::Microsoft\.AspNetCore\.Components\.Parameter\] public (\S+) (\w+) \{ get; set; \}(.*)$/gm)]
    .filter(([, type]) => !type.includes("EventCallback"));
  assert.ok(parameters.length > 40, `found ${parameters.length} parameters`);
  assert.deepEqual(
    requestMembers(record).map(([, type, name, init]) => `${type} ${name}${init}`),
    ['string Value = "";', ...parameters.map(([, type, name, init]) => `${type} ${name}${init}`)],
  );
  assert.ok(!/ (OnMd\w+|Name|Formatter|Parser|Chips|AdditionalAttributes) \{/.test(record), "events, name, deferred members, and attributes are not request members");
  assert.ok(cs.includes("    private partial string PrerenderValue();\n"));
  assert.deepEqual(builderLines(cs, "MdTextFieldPrerenderRequest"), [
    "        Value = PrerenderValue(),",
    ...parameters.map(([, , name]) => `        ${name} = ${name},`),
  ]);
});

test("Generate: a deprecated parameter or slot keeps [Obsolete] on its record member, and its copy is wrapped in a CS0618 pragma (CS0612 without a message)", () => {
  const result = run((docs) => {
    component(docs).props[0].deprecation = "Use aria-label.";
    component(docs).slots[0].deprecation = "";
  });
  const record = output(result, FIXTURE_REQUEST);
  assert.ok(record.includes('    [global::System.Obsolete("Use aria-label.")]\n    public string Label { get; init; } = "";\n'));
  assert.ok(record.includes("    [global::System.Obsolete]\n    public string? LeadingIcon { get; init; }\n"));
  const cs = output(result, FIXTURE_CS);
  // A message-less [Obsolete] raises CS0612, not CS0618 (checked against the .NET 10 compiler).
  assert.deepEqual(builderLines(cs, "MdFixturePrerenderRequest"), [
    "        Value = PrerenderValue(),",
    "#pragma warning disable CS0618 // a deprecated parameter is still prerendered",
    "        Label = Label,",
    "#pragma warning restore CS0618",
    "#pragma warning disable CS0612 // a deprecated parameter is still prerendered",
    "        LeadingIcon = LeadingIcon,",
    "#pragma warning restore CS0612",
  ]);
  // Without a deprecation there is no pragma, and every public record member carries a summary.
  const plain = output(run(), FIXTURE_REQUEST);
  assert.ok(!/CS061[28]/.test(output(run(), FIXTURE_CS)));
  const lines = plain.split("\n");
  lines.forEach((line, index) => {
    if (/^\s*public /.test(line)) assert.match(lines[index - 1], /<\/summary>$/, `no summary before: ${line}`);
  });
});

test("Generate: the record leaves out deferred, parameterless-semantic, core-owned, parent-owned, and collection properties and events; a bound enum is the record's Value type", () => {
  const result = run((docs) => {
    component(docs).props[1] = literals("value", ["filled", "outlined"], { mutable: true });
    component(docs).props.push(prop("formatter"), prop("name"), prop("focused", { mutable: true }), prop("active", { mutable: true }), prop("options", { mutable: true }));
    Object.assign(fixture(docs).properties, {
      formatter: { deferred: "function-valued" },
      name: { class: "semantic", owner: "forms", parameter: false },
      focused: { class: "core-owned" },
      active: { class: "parent-owned" },
      options: { class: "collection" },
    });
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase" };
  });
  const record = output(result, FIXTURE_REQUEST);
  assert.deepEqual(requestMembers(record).map(([, type, name, init]) => `${type} ${name}${init}`), [
    "global::Awc.Blazor.Components.MdFixtureValue Value = global::Awc.Blazor.Components.MdFixtureValue.Filled;",
    'string Label = "";',
    "string? LeadingIcon",
  ]);
  assert.ok(output(result, FIXTURE_CS).includes("    private partial global::Awc.Blazor.Components.MdFixtureValue PrerenderValue();\n"));

  // An MdComponentBase kind has no bound member and no PrerenderValue.
  const other = output(result, `${GENERATED_DIRECTORY}/MdOtherPrerenderRequest.g.cs`);
  assert.deepEqual(requestMembers(other).map(([, , name]) => name), ["Tone"]);
  const otherCs = output(result, `${GENERATED_DIRECTORY}/MdOther.g.cs`);
  assert.ok(!otherCs.includes("PrerenderValue"));
  assert.deepEqual(builderLines(otherCs, "MdOtherPrerenderRequest"), ["        Tone = Tone,"]);
  assert.deepEqual(result.outputs.map(([path]) => path), [
    FIXTURE_CS, FIXTURE_REQUEST, `${GENERATED_DIRECTORY}/MdOther.g.cs`, `${GENERATED_DIRECTORY}/MdOtherPrerenderRequest.g.cs`, METADATA_TABLE, SSR_METADATA_TABLE,
  ]);
});

test("Generate: a member named like an AwcPrerenderRequest member, or a {Name}PrerenderRequest type name already taken, is AWC4006 and nothing is written", () => {
  for (const core of ["tag", "children", "equalityContract", "printMembers"]) {
    assertReports(run((docs) => { component(docs).props.push(prop(core)); }), "AWC4006", `MdFixturePrerenderRequest.${pascal(core)}`, /property \w+ hides a member of AwcPrerenderRequest/);
  }
  assertReports(run((docs) => { fixture(docs).slots["leading-icon"] = { parameter: "Tag" }; }), "AWC4006", "MdFixturePrerenderRequest.Tag", /slot leading-icon hides a member of AwcPrerenderRequest/);
  assertReports(run((docs) => { component(docs).props.push(prop("mdFixturePrerenderRequest")); }), "AWC4006", "MdFixturePrerenderRequest.MdFixturePrerenderRequest", /the prerender request's own name/);
  // The hook and the base members the builder relies on.
  assertReports(run((docs) => { component(docs).props.push(prop("prerenderValue")); }), "AWC4006", "MdFixture.PrerenderValue", /and the prerender value hook/);
  assertReports(run((docs) => { component(docs).props.push(prop("createPrerenderRequest")); }), "AWC4006", "MdFixture.CreatePrerenderRequest", /hides a member of MdInputBase/);
  assertReports(run((docs) => { component(docs).props.push(prop("createCatalogPrerenderRequest")); }), "AWC4006", "MdFixture.CreateCatalogPrerenderRequest", /hides a member of MdInputBase/);
  assertReports(run((docs) => { component(docs).props.push(prop("catalogChanged")); }), "AWC4006", "MdFixture.CatalogChanged", /hides a member of MdInputBase/);
  assertReports(run((docs) => {
    component(docs, "md-other").props.push(prop("catalogChanged"));
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase" };
  }), "AWC4006", "MdOther.CatalogChanged", /hides a member of MdComponentBase/);
  assertReports(run((docs) => { component(docs).props.push(prop("prerenderer")); }), "AWC4006", "MdFixture.Prerenderer", /hides a member of MdInputBase/);
  assert.deepEqual(run((docs) => {
    component(docs, "md-other").props.push(prop("prerenderValue"));
    docs.components["md-other.json"] = { mode: "shell", base: "MdComponentBase" };
  }).problems, [], "only an MdInputBase kind declares PrerenderValue");
  // A name reported for the component is not reported again for its record.
  const once = run((docs) => { component(docs).props.push(prop("toString")); });
  assert.deepEqual(once.problems.filter((problem) => problem.args.parameter === "ToString").map((problem) => problem.args.component), ["MdFixture"]);
  // Type names: an enum of the same kind, or another kind's component.
  assertReports(run((docs) => { component(docs).props.push(literals("prerenderRequest", ["near", "far"])); }), "AWC4006", "MdFixture.MdFixturePrerenderRequest", /type name also generated for md-fixture/);
  assertReports(run((docs) => {
    docs.metadata.components.push(kind("md-fixture-prerender-request"));
    docs.components["md-fixture-prerender-request.json"] = { mode: "shell", base: "MdComponentBase" };
  }), "AWC4006", "MdFixturePrerenderRequest.MdFixturePrerenderRequest", /type name also generated for md-fixture/);
  // Type names that differ only in case are one file on a case-insensitive file system.
  assertReports(run((docs) => { component(docs).props.push(literals("prerenderrequest", ["near", "far"])); }), "AWC4006", "MdFixture.MdFixturePrerenderRequest", /type name also generated for md-fixture/);
});

test("Generate: a bound property's non-literal default is left to C# (the builder always assigns Value); a literal that does not fit is still AWC4001", () => {
  const computed = output(run((docs) => { component(docs).props[1].default = "this.unsetValue"; }), FIXTURE_REQUEST);
  assert.ok(computed.includes("    public string Value { get; init; } = default!;\n"), computed);
  const absent = output(run((docs) => {
    component(docs).props[1] = literals("value", ["filled", "outlined"], { mutable: true, default: null });
  }), FIXTURE_REQUEST);
  assert.ok(absent.includes("    public global::Awc.Blazor.Components.MdFixtureValue Value { get; init; }\n"), absent);
  assertReports(run((docs) => { component(docs).props[1].default = "3"; }), "AWC4001", "md-fixture.value", /does not fit string/);
});

test("Generate: a deprecated bound property keeps [Obsolete] on the record's Value, and its assignment is wrapped in the matching pragma", () => {
  for (const [deprecation, attribute, warning] of [["Use selected.", '[global::System.Obsolete("Use selected.")]', "CS0618"], ["", "[global::System.Obsolete]", "CS0612"]]) {
    const result = run((docs) => { component(docs).props[1].deprecation = deprecation; });
    assert.ok(output(result, FIXTURE_REQUEST).includes(`    ${attribute}\n    public string Value { get; init; } = "";\n`));
    assert.deepEqual(builderLines(output(result, FIXTURE_CS), "MdFixturePrerenderRequest"), [
      `#pragma warning disable ${warning} // a deprecated parameter is still prerendered`,
      "        Value = PrerenderValue(),",
      `#pragma warning restore ${warning}`,
      "        Label = Label,",
      "        LeadingIcon = LeadingIcon,",
    ]);
  }
});

// ---------------------------------------------------------------- CLI and check

test("Build, stale: a hand edit, an extra *.g.cs, or changed inputs fail --check, naming each file and the command, writing nothing", (t) => {
  const root = tempRoot(t);
  assert.equal(cli(root).status, 0);
  assert.equal(cli(root, "--check").status, 0);

  writeFileSync(join(root, TEXT_FIELD), `${readFileSync(join(root, TEXT_FIELD), "utf8")}// hand edit\n`);
  writeFileSync(join(root, GENERATED_DIRECTORY, "Extra.g.cs"), "// stray\n");
  const stale = cli(root, "--check");
  assert.equal(stale.status, 1);
  assert.ok(stale.stderr.split(/\r?\n/).includes(`  - ${TEXT_FIELD}`));
  assert.match(stale.stderr, /- src\/Awc\.Blazor\/Components\/Generated\/Extra\.g\.cs/);
  assert.ok(stale.stderr.includes(COMMAND));
  assert.ok(readFileSync(join(root, TEXT_FIELD), "utf8").endsWith("// hand edit\n"));
  assert.ok(existsSync(join(root, GENERATED_DIRECTORY, "Extra.g.cs")));

  // generate repairs both: it rewrites the edited file and removes the stray one.
  assert.equal(cli(root).status, 0);
  assert.ok(!existsSync(join(root, GENERATED_DIRECTORY, "Extra.g.cs")));
  assert.equal(cli(root, "--check").status, 0);

  // Inputs changed without regenerating.
  const override = join(root, "generator/overrides/components/awc-text-field.json");
  writeFileSync(override, readFileSync(override, "utf8").replace('"parameter": "LeadingIcon"', '"parameter": "StartIcon"'));
  const changed = cli(root, "--check");
  assert.equal(changed.status, 1);
  assert.ok(changed.stderr.includes(TEXT_FIELD) && changed.stderr.includes(METADATA_TABLE));
  assert.ok(readFileSync(join(root, TEXT_FIELD), "utf8").includes(" LeadingIcon "));
});

test("a generated file whose name differs only in case is replaced, not lost", (t) => {
  const root = tempRoot(t);
  assert.equal(cli(root).status, 0);
  const directory = join(root, GENERATED_DIRECTORY);
  renameSync(join(directory, "MdTextField.g.cs"), join(directory, "mdtextfield.g.cs"));
  assert.equal(cli(root, "--check").status, 1);
  assert.equal(cli(root).status, 0);
  const outputs = REAL_OUTPUT.filter(path => path.startsWith(GENERATED_DIRECTORY + "/"));
  assert.deepEqual(readdirSync(directory).sort(), outputs.map(path => path.split("/").at(-1)).sort());
  assert.equal(readFileSync(join(directory, "MdTextField.g.cs"), "utf8"), readFileSync(join(realRoot, TEXT_FIELD), "utf8"));
  assert.equal(cli(root, "--check").status, 0);
});

test("dotfiles and editor temp files under overrides/ are ignored; any other stray file or directory is a tool error", (t) => {
  const root = tempRoot(t);
  const overrides = join(root, "generator/overrides");
  for (const name of [".DS_Store", "binding.json~"]) writeFileSync(join(overrides, name), "x");
  for (const name of [".DS_Store", ".md-text-field.json.swp", "awc-text-field.json~", "#awc-text-field.json#", "awc-text-field.json.tmp"]) {
    writeFileSync(join(overrides, "components", name), "x");
  }
  assert.equal(cli(root).status, 0, cli(root).stderr);

  writeFileSync(join(overrides, "notes.txt"), "x");
  writeFileSync(join(overrides, "components", "README.md"), "x");
  mkdirSync(join(overrides, "components", "drafts"));
  const failed = cli(root, "--check");
  assert.equal(failed.status, 1);
  for (const path of ["generator/overrides/notes.txt", "generator/overrides/components/README.md", "generator/overrides/components/drafts"]) {
    assert.ok(failed.stderr.includes(`${path}: is not a generator input`), failed.stderr);
  }
});

test("an unregistered diagnostic ID elsewhere in the sources does not block component generation", (t) => {
  const root = tempRoot(t);
  mkdirSync(join(root, "src/Awc.Blazor"), { recursive: true });
  writeFileSync(join(root, "src/Awc.Blazor/Stray.cs"), "// AWC1999 is not registered\n");
  assert.ok(loadRegistry({ root }).errors.length > 0, "the scan still catches it");
  assert.deepEqual(generate({ root }).problems, []);
});

test("CLI: problems print every message and exit 1 writing nothing; an unknown argument exits 2; missing metadata names the Core build", (t) => {
  const root = tempRoot(t);
  const override = join(root, "generator/overrides/components/awc-text-field.json");
  const document = JSON.parse(readFileSync(override, "utf8"));
  document.mode = "razor";
  delete document.events.mdChange;
  delete document.properties.value;
  writeFileSync(override, JSON.stringify(document));
  const failed = cli(root);
  assert.equal(failed.status, 1);
  for (const id of ["AWC4002", "AWC4003", "AWC4005"]) assert.ok(failed.stderr.includes(`${id}: `), failed.stderr);
  assert.ok(failed.stderr.includes("nothing written"));
  assert.ok(!existsSync(join(root, GENERATED_DIRECTORY)));
  assert.ok(!existsSync(join(root, METADATA_TABLE)));

  const unknown = cli(root, "--write");
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown argument/);

  writeFileSync(override, "{ not json");
  const broken = cli(root, "--check");
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /awc-text-field\.json: cannot be read as JSON/);

  const bare = tempRoot(t, { metadata: false });
  const missing = cli(bare, "--check");
  assert.equal(missing.status, 1);
  assert.ok(missing.stderr.includes("metadata/awc-components.json: is missing; the production Core build writes it (`pnpm --filter @awc-ui/core build`)"), missing.stderr);
});

test("generates typed MdTextField methods from Core method arguments and Promise results", () => {
  const cs = readFileSync(join(realRoot, TEXT_FIELD), "utf8");
  assert.match(cs, /Task FocusAsync\(global::System.Threading.CancellationToken cancellationToken = default\)/);
  assert.match(cs, /Task<bool> CheckValidityAsync\(global::System.Threading.CancellationToken cancellationToken = default\)/);
  assert.match(cs, /Task SetCustomValidityAsync\(string message, global::System.Threading.CancellationToken cancellationToken = default\)/);
  assert.match(cs, /CallVoidMethodAsync\("setCustomValidity", MethodArguments\(message\), cancellationToken\)/);
  assert.doesNotMatch(cs, /GetInputElementAsync|GetValidityAsync/);
});

test("a Core property can use a distinct public Razor name while retaining its wire name", () => {
  const result = run(docs => {
    fixture(docs).properties.label = { class: "consumer", name: "DisplayLabel" };
  });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.kinds[0].properties.find(property => property.core === "label").parameter, "DisplayLabel");
  assert.ok(result.kinds[0].request.members.some(member => member.name === "DisplayLabel"));
  assertReports(run(docs => {
    fixture(docs).properties.label = { class: "consumer", name: "Value" };
  }), "AWC4006", "Value");
});

test("MdMeter projects all passive Core properties with a scoped scalar options writer", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const meter = result.kinds.find(({ tag }) => tag === "awc-meter");
  assert.equal(meter.support, "server-prerender");
  assert.equal(meter.experimental, undefined);
  assert.equal(meter.mode, "shell");
  assert.deepEqual(meter.presentation.properties.map(({ core }) => core), [
    "color", "density", "formatOptions", "label", "locale", "max", "min", "showLabel",
    "showValue", "size", "thickness", "value", "valueText", "variant",
  ]);
  assert.deepEqual([meter.events, meter.methods, meter.slots, meter.deferred], [[], [], [], []]);
  for (const name of ["role", "aria-label", "aria-labelledby", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) {
    assert.ok(meter.reserved.attributes.includes(name));
  }
  assert.deepEqual(meter.reserved.declarations, ["--_c-main", "--_c-container", "--_thickness", "--_size"]);
  const cs = output(result, METER);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public string Color .* = "primary";/);
  assert.match(cs, /public global::Awc\.Blazor\.Components\.MdMeterFormatOptions\? FormatOptions/);
  assert.match(cs, /json\.WriteString\("formatOptions", FormatOptions\?\.ToWireValue\(\)\);/);
});

test("MdSkeleton projects Core properties into the typed Server shell", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const skeleton = result.kinds.find(({ tag }) => tag === "awc-skeleton");
  assert.equal(skeleton.support, "server-prerender");
  assert.equal(skeleton.experimental, undefined);
  assert.equal(skeleton.mode, "shell");
  assert.deepEqual(skeleton.presentation.properties.map(({ core, parameter }) => [core, parameter]), [
    ["animation", "Animation"], ["announce", "Announce"], ["ariaLabelProp", "Label"],
    ["density", "Density"], ["fullHeight", "FullHeight"], ["fullWidth", "FullWidth"],
    ["height", "Height"], ["lines", "Lines"], ["variant", "Variant"], ["width", "Width"],
  ]);
  assert.deepEqual([skeleton.events, skeleton.methods, skeleton.slots, skeleton.deferred], [[], [], [], []]);
  for (const attribute of ["role", "aria-label", "aria-labelledby", "aria-busy", "aria-live", "aria-hidden"]) {
    assert.ok(skeleton.reserved.attributes.includes(attribute));
  }
  assert.deepEqual(skeleton.reserved.declarations, ["--_w", "--_h"]);
  const cs = output(result, SKELETON);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public int Lines .* = 1;/);
  assert.match(cs, /json\.WriteString\("ariaLabelProp", Label\);/);
});

test("MdStatusDot projects all Core properties into the typed Server shell", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const dot = result.kinds.find(({ tag }) => tag === "awc-status-dot");
  assert.equal(dot.support, "server-prerender");
  assert.equal(dot.experimental, undefined);
  assert.equal(dot.mode, "shell");
  assert.deepEqual(dot.presentation.properties.map(({ core, parameter }) => [core, parameter]), [
    ["density", "Density"], ["inline", "Inline"], ["label", "Label"], ["live", "Live"],
    ["shape", "Shape"], ["size", "Size"], ["state", "State"],
  ]);
  assert.deepEqual([dot.events, dot.methods, dot.slots, dot.deferred], [[], [], [], []]);
  for (const attribute of ["role", "aria-label", "aria-labelledby", "aria-hidden", "aria-live"]) {
    assert.ok(dot.reserved.attributes.includes(attribute));
  }
  const cs = output(result, STATUS_DOT);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /public string Label .* = "";/);
  for (const [name, defaultValue] of [["Shape", "Rect"], ["Size", "Medium"], ["State", "Neutral"]]) {
    assert.ok(cs.includes(`MdStatusDot${name} ${name} { get; set; } = global::Awc.Blazor.Components.MdStatusDot${name}.${defaultValue};`));
  }
});

test("MdAutocomplete emits a string commit binding and no prerender request", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  const kind = result.kinds.find(({ tag }) => tag === "awc-autocomplete");
  assert.deepEqual(kind.binding, { property: "value", event: "mdChange", wire: "string" });
  assert.equal(kind.request, null);
  const cs = output(result, `${GENERATED_DIRECTORY}/MdAutocomplete.g.cs`);
  assert.doesNotMatch(cs, /Experimental/);
  assert.match(cs, /class MdAutocomplete : global::Awc.Blazor.Components.MdInputBase<string>/);
  assert.match(cs, /InteractiveOnlyTag => "awc-autocomplete"/);
  assert.doesNotMatch(cs, /CreatePrerenderRequest|PrerenderValue/);
  assert.equal(result.outputs.some(([path]) => path.endsWith("MdAutocompletePrerenderRequest.g.cs")), false);
  assert.deepEqual(kind.events.map(({ core, class: route, frequency }) => [core, route, frequency]), [
    ["mdChange", "value", undefined],
    ["mdClear", "command", undefined],
    ["mdClose", "command", undefined],
    ["mdInput", "notification", "latest"],
    ["mdOpen", "command", undefined],
    ["mdValidityChange", "notification", "every"],
  ]);
  assert.deepEqual(kind.methods.map(({ core, name }) => [core, name]), [
    ["checkValidity", "CheckValidityAsync"],
    ["closeMenu", "CloseAsync"],
    ["focusInput", "FocusAsync"],
    ["reportValidity", "ReportValidityAsync"],
    ["setCustomValidity", "SetCustomValidityAsync"],
    ["showMenu", "ShowAsync"],
  ]);
  for (const name of ["open", "input-value", "multiple", "virtualize", "name"]) {
    assert.ok(kind.reserved.attributes.includes(name), name);
  }
});


test("the Search and OTP previews bind immediate edits and emit no prerender request", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  for (const [tag, name] of [
    ["awc-search", "MdSearch"],
    ["awc-otp-field", "MdOtpField"],
  ]) {
    const kind = result.kinds.find(each => each.tag === tag);
    assert.equal(kind.binding.event, "mdInput");
    const cs = output(result, `${GENERATED_DIRECTORY}/${name}.g.cs`);
    assert.doesNotMatch(cs, /Experimental/);
    assert.equal(kind.support, "server-prerender");
    assert.ok(cs.includes("MdInputBase<string>"));
    assert.equal(result.outputs.some(([path]) => path.endsWith(`${name}PrerenderRequest.g.cs`)), false);
  }
});

test("MdAppBar emits a Server Shell with the three qualified display literals", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  const cs = output(result, `${GENERATED_DIRECTORY}/MdAppBar.g.cs`);
  const bar = result.kinds.find(({ tag }) => tag === "awc-app-bar");
  assert.equal(bar.support, "server-prerender");
  assert.equal(bar.experimental, undefined);
  assert.equal(bar.mode, "shell");
  assert.match(cs, /InteractiveOnlyTag => "awc-app-bar"/);
  assert.doesNotMatch(cs, /CreatePrerenderRequest|\bSearch\b/);
  const variant = bar.properties.find(property => property.core === "variant");
  assert.deepEqual(variant.mapped.members.map(member => member.literal), ["large", "medium", "small"]);
  assert.match(variant.deferredLiterals.search, /qualification/);
  assert.deepEqual(bar.events.map(event => [event.core, event.class]), [["mdLeadingClick", "command"]]);
  assert.equal(bar.deferred.filter(member => member.kind === "slot").length, 6);
});


test("MdSparkline emits only typed data, reviewed methods, and a nullable click value", () => {
  const sparkline = emittedKinds().find(kind => kind.tag === "awc-sparkline");
  assert.equal(sparkline.support, "server-prerender");
  assert.equal(sparkline.experimental, undefined);
  assert.deepEqual(sparkline.methods.map(method => [method.core, method.result]), [
    ["refreshTheme", "void"], ["resize", "void"],
  ]);
  assert.equal(sparkline.properties.find(property => property.core === "data").mapped.csharp,
    "global::System.Collections.Generic.IReadOnlyList<double?>");
  assert.deepEqual(sparkline.events[0].members.map(member => [member.core, member.csharp]),
    [["dataIndex", "double"], ["value", "double?"]]);
  for (const name of ["valueFormatter", "getInstance", "mdReady"]) {
    assert.ok(sparkline.deferred.some(member => member.core === name));
  }
});

test("the promoted catalog declares its support boundary and preserves all Core deferrals", () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  assert.deepEqual(result.problems, []);
  assert.equal(result.kinds.length, 80);
  const baseline = ["awc-button", "awc-checkbox", "awc-select", "awc-select-option", "awc-text-field"];
  for (const kind of result.kinds) {
    const cs = output(result, `${GENERATED_DIRECTORY}/${kind.name}.g.cs`);
    assert.equal(kind.experimental, undefined, kind.name);
    assert.doesNotMatch(cs, /Experimental/);
    if (baseline.includes(kind.tag)) {
      assert.equal(kind.support, undefined, kind.name);
      assert.ok(kind.request, kind.name);
      assert.doesNotMatch(cs, /outside this component's supported profile/);
      continue;
    }
    assert.equal(kind.support, "server-prerender", kind.name);
    assert.match(cs, /Supported in Interactive Server with prerendering enabled or disabled/);
    assert.match(cs, /Other hosting modes remain outside this component's supported profile/);
    for (const member of kind.deferred) {
      assert.ok(cs.includes(`${member.kind} <c>${member.core}</c>:`), `${kind.name}.${member.core}`);
    }
    if (kind.request) {
      assert.match(output(result, `${GENERATED_DIRECTORY}/${kind.request.name}.g.cs`), /outside this component's supported profile/);
    }
  }
  // Support is a declaration contract; the browser table retains only its runtime fields.
  assert.doesNotMatch(output(result, METADATA_TABLE), /experimental:|support:/);
});

test("support metadata is explicit, validated, XML-safe, and independent of runtime projection", () => {
  const baseline = run();
  const result = run(docs => {
    fixture(docs).support = "server-no-prerender";
    fixture(docs).methods.setFocus.deferred = "Use `Focus` <only> & await qualification.";
  });
  assert.deepEqual(result.problems, []);
  assert.equal(output(result, METADATA_TABLE), output(baseline, METADATA_TABLE));
  const cs = output(result, FIXTURE_CS);
  assert.match(cs, /method <c>setFocus<\/c>: Use <c>Focus<\/c> &lt;only&gt; &amp; await qualification/);
  assert.doesNotMatch(cs, /Experimental/);
  for (const value of ["", "all", false, ["server-no-prerender"]]) {
    assertTool(run(docs => { fixture(docs).support = value; }), /support:/);
  }
  assertTool(run(docs => {
    fixture(docs).support = "server-no-prerender";
    fixture(docs).experimental = "AWC1234";
  }), /support: cannot be combined with experimental/);
});

test("multiline deferred reasons stay inside one XML documentation comment", () => {
  for (const separator of ["\r\n", "\r", "\n", "\u0085", "\u2028", "\u2029"]) {
    const result = run(docs => {
      fixture(docs).support = "server-no-prerender";
      fixture(docs).methods.setFocus.deferred = `Use \`Focus${separator}Async\`${separator}<only> & await qualification.`;
    });
    assert.deepEqual(result.problems, [], "multiline deferred reasons are accepted inputs");
    const cs = output(result, FIXTURE_CS);
    assert.ok(cs.split("\n").includes(
      "/// <item><description>method <c>setFocus</c>: Use <c>Focus Async</c> &lt;only&gt; &amp; await qualification.</description></item>"),
    `reason must remain on one XML comment line for ${JSON.stringify(separator)}`);
    assert.doesNotMatch(cs, /[\r\u0085\u2028\u2029]/);
  }
});


test("SSR projection inventory preserves exact Core attributes and ownership", () => {
  const inputs = loadInputs({ root: realRoot });
  const result = build({ inputs, registry });
  const catalog = JSON.parse(output(result, SSR_METADATA_TABLE));
  assert.deepEqual(Object.keys(catalog), result.kinds.map(kind => kind.tag));
  assert.equal(Object.keys(catalog).length, 80);
  for (const component of inputs.metadata.components) {
    const kind = catalog[component.tag];
    if (!kind) continue;
    for (const property of component.props) {
      if (!kind.properties[property.name]) continue;
      assert.equal(kind.properties[property.name].attribute, property.attribute, `${component.tag}.${property.name}`);
    }
  }
  assert.equal(catalog["awc-avatar"].properties.colorFromName.attribute, "color-from-name");
  assert.equal(catalog["awc-switch"].binding.property, "selected");
  assert.equal(catalog["awc-table-cell"].mode, "registration-only");
  assert.equal(catalog["awc-text-field"].properties.value.class, "bound");
  assert.ok(catalog["awc-text-field"].reserved.attributes.includes("data-awc-*"));
});


test("SSR enums use qualified literals and preserve intentional falsy mappings", async () => {
  const result = build({ inputs: loadInputs({ root: realRoot }), registry });
  const catalog = JSON.parse(output(result, SSR_METADATA_TABLE));
  const { propertyValue } = await import("../../src/Awc.Blazor.Ssr/node/catalog-renderer.mjs");
  const variant = catalog["awc-app-bar"].properties.variant;
  for (const value of ["small", "medium", "large"]) assert.equal(propertyValue(variant, value), true);
  assert.equal(propertyValue(variant, "search"), false, "deferred AppBar search variant must not enter SSR");
  for (const kind of result.kinds) for (const enumeration of kind.enums) {
    const definition = catalog[kind.tag].properties[enumeration.core];
    for (const member of enumeration.members) assert.equal(propertyValue(definition, member.literal), true);
    if (enumeration.falsy !== undefined) assert.equal(propertyValue(definition, enumeration.falsy), true);
    if (enumeration.falsy === false) assert.equal(propertyValue(definition, true), false, "literal false is not boolean");
    assert.equal(propertyValue(definition, null), definition.nullable);
  }
});

test("catalog prerender profile documents its private SSR dependency without widening hosting modes", () => {
  const result = run(docs => { fixture(docs).support = "server-prerender"; });
  assert.deepEqual(result.problems, []);
  assert.match(output(result, FIXTURE_CS), /prerendering enabled or disabled/);
  assert.match(output(result, FIXTURE_CS), /requires the matching Awc.Blazor.Ssr provider/);
  assert.match(output(result, FIXTURE_CS), /Other hosting modes remain outside/);
  assert.doesNotMatch(output(result, METADATA_TABLE), /support:/);
});
