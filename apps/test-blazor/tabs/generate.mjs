import { readFileSync, writeFileSync } from "node:fs";
import { buildFromDocuments } from "../../../packages/blazor/generator/generate.mjs";
import { loadRegistry } from "../../../packages/blazor/generator/diagnostics/registry.mjs";
import { fileURLToPath } from "node:url";

const root = new URL("../../../packages/blazor/", import.meta.url);
const read = (name, base = import.meta.url) => JSON.parse(readFileSync(new URL(name, base), "utf8"));
const { entries: registry, errors } = loadRegistry({ root: fileURLToPath(root), scan: false });
if (errors.length) throw new Error(errors.join("\n"));
const collection = read("./overrides/collection.json");
const { problems, outputs, kinds } = buildFromDocuments({
  metadata: read("./metadata/awc-components.json", root),
  binding: read("./generator/overrides/binding.json", root),
  helpers: read("./generator/overrides/helper-components.json", root),
  components: {
    "awc-tabs.json": read("./overrides/awc-tabs.json"),
    "awc-tab.json": read("./overrides/awc-tab.json"),
  },
  registry,
});
if (problems.length) throw new Error(problems.map(problem => problem.text).join("\n"));
const child = kinds.find(kind => kind.name === collection.child && kind.mode === "registration-only");
if (!child?.request.members.some(member => member.name === collection.key && member.csharp === "string") ||
    !/^[A-Z][A-Za-z0-9]+$/.test(collection.dataParameter)) {
  throw new Error("The Tabs collection needs a registration-only child, a string key member and a valid parameter");
}

function inject(text, anchor, replacement) {
  const position = text.indexOf(anchor);
  if (position < 0 || position !== text.lastIndexOf(anchor)) {
    throw new Error("The Tabs generator template changed");
  }
  return text.replace(anchor, replacement);
}

const labNamespace = "Awc.Blazor.Prototype.Client.TabsLab";
const command = "node apps/test-blazor/tabs/generate.mjs";
for (const [file, content] of outputs) {
  const name = file.split("/").at(-1);
  // This lab uses a local prerender port, not the production SSR catalog.
  if (name === "catalog-metadata.generated.json") continue;
  let text = content.replaceAll("pnpm --filter @awc-ui/blazor generate", command);
  if (name.endsWith(".cs")) {
    text = text.replace(/^namespace Awc\.Blazor\.(Components|Prerendering);$/m, `namespace ${labNamespace};`)
      .replaceAll("global::Awc.Blazor.Components.MdTab", `global::${labNamespace}.MdTab`)
      .replaceAll("global::Awc.Blazor.Prerendering.MdTab", `global::${labNamespace}.MdTab`);
  }
  if (name === "MdTabs.g.cs") {
    const anchor = "{\n";
    const declaration = `    [global::Microsoft.AspNetCore.Components.Parameter]\n    public global::System.Collections.Generic.IReadOnlyList<${collection.child}Data>? ${collection.dataParameter} { get; set; }\n`;
    text = inject(text, "partial class MdTabs : global::Awc.Blazor.Components.MdComponentBase\n" + anchor,
      "partial class MdTabs : global::Awc.Blazor.Components.MdComponentBase\n" + anchor + declaration);
    // The generator now supplies Children. Keep the lab's existing request field.
    text = inject(text, "        Value = PrerenderValue(),", "        ActiveTabIndex = ActiveTabIndex,");
    text = inject(text, "    private static readonly string[] ImmutableParameterNames",
      `    private static string? CollectionKey(${collection.child}Data tab) => string.IsNullOrEmpty(tab.Key) ? tab.${collection.key} : tab.Key;\n\n    private static readonly string[] ImmutableParameterNames`);
  }
  if (name === "MdTabsPrerenderRequest.g.cs") {
    text = inject(text, "The bound <c>Value</c>", "The bound <c>ActiveTabIndex</c>");
    text = inject(text, "public int Value { get; init; }", "public int ActiveTabIndex { get; init; }");
  }
  if (name === "MdTab.g.cs") {
    const anchor = "partial class MdTab : global::Microsoft.AspNetCore.Components.ComponentBase\n{\n";
    text = inject(text, anchor, anchor + "    [global::Microsoft.AspNetCore.Components.Parameter]\n    public string? Key { get; set; }\n");
    // The lab registers tab labels only. Its request has no panel text.
    text = inject(text, "        PanelText = PanelText,\n", "");
  }
  if (name === "MdTabPrerenderRequest.g.cs") {
    text = inject(text, `
    /// <summary>The <see cref="global::${labNamespace}.MdTab.PanelText"/> parameter.</summary>
    public string PanelText { get; init; } = "";
`, "");
  }
  const destination = new URL(`./Generated/${name}`, import.meta.url);
  if (process.argv.includes("--check")) {
    if (readFileSync(destination, "utf8") !== text) throw new Error(`Stale Tabs output ${name}`);
  } else {
    writeFileSync(destination, text);
  }
}
