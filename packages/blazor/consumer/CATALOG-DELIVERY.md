# Local catalog delivery consumer

This independent consumer checks the implemented public Md surface and a bounded
sample of semantic families in **Interactive Server**. The default retains
prerendering disabled; `--prerender` selects the optional private SSR provider.
It does not change `run.py`, `run-ssr.py`, their browser hooks, or the exhaustive
qualification verifier. It never builds the library or publishes a package.

From the repository root, using an already packed candidate:

```sh
python3 packages/blazor/consumer/run-catalog.py \
  --package /absolute/path/to/AWCUI.Blazor.1.3.2.nupkg \
  --browser-engine chromium --browser-engine firefox --browser-engine webkit
```

Use Python 3.10+, the pinned .NET 10 SDK, repository Node dependencies and the
selected Playwright browser installations. `--dotnet /absolute/path/to/dotnet`
selects an SDK outside PATH. `--dependency-source /read-only/local/feed` supplies
framework dependencies offline; the default is NuGet.org. A global NuGet cache
containing dependency `.nupkg` files can serve as the read-only source. The runner
uses a fresh private restore cache. `--scratch-parent /private/tmp` selects the
existing directory in which evidence is retained; a Git checkout is rejected.
Chromium is the default when no browser engine is specified.

## Catalog prerender profile

Set `BASE_PACKAGE` and `SSR_PACKAGE` to the exact `AWCUI.Blazor` and
`AWCUI.Blazor.Ssr` candidate pair’s absolute
`.nupkg` paths and run:

```sh
python3 packages/blazor/consumer/run-catalog.py \
  --package "$BASE_PACKAGE" --prerender --ssr-package "$SSR_PACKAGE" \
  --node /absolute/path/to/node
```

This profile defaults to Chromium, Firefox and WebKit. An explicit
`--browser-engine` selection runs only those engines and is recorded as such.
Omit `--node` to resolve Node from PATH. The runner records its executable and
version and configures `AddAwcBlazorSsr` in the generated server application.
Use `--base-path /portal` to repeat the published consumer under a subpath.
The runner applies the normal ASP.NET Core path-base middleware, sets the document
base, and records the tested mount in its result. The default tests the root.
Both packages must have the same version, and the SSR dependency must pin that
exact base version. Both are restricted to the private feed and verified after
restore. The catalog page uses `InteractiveServerRenderMode(prerender: true)`.

For each engine, the browser withholds the Blazor bootstrap, saves the actual
HTTP HTML, and requires nonempty declarative shadow markup for the extended
catalog and supported baseline projections. Exactly the baseline Submit button
uses its documented visible Browser-only readout; its pending text and geometry
are required, and no extended component may use that exception. It checks initial native values, collection declarations and content,
then checks that DSD is adopted and normally visible hosts have visible geometry
before bootstrap. Closed dialogs, menus and snackbars retain their closed state;
their initial markup and content are still required. A screenshot records this
stage. After bootstrap is released, the same Core hosts must be retained and all
15 interactions below run unchanged.

The new profile is a verification path, not a claim that new packages have
passed. Do not use rc.1 or synthetic fixture results as evidence for the new
prerender scope. This bounded probe does not replace the parent's motion,
early-input, failure or full integration checks.

`--compile-only` skips browser execution explicitly. It still publishes and
starts the installed application, verifying the public type inventory. A failed
publish exits nonzero and preserves its diagnostics. Historical negative
proofs against an old Experimental package used the runner from that source
snapshot, without suppressions or a browser run. The archived command below
is not accepted by the current runner, which requires the `AWCUI.*` IDs:

```sh
python3 packages/blazor/consumer/run-catalog.py \
  --package /absolute/path/to/Awc.Blazor.1.1.0-dev.catalog.6.nupkg \
  --compile-only
```

The negative proof is valid only when restore succeeds and the publish log shows
the expected Experimental diagnostics. Missing SDKs, failed restore, invalid
sample code or a missing browser are not proof of API promotion.

## What the consumer checks

- A stock .NET Blazor Server template lives outside the checkout and installs the
  exact input package from a private feed. Restore source mapping restricts
  `AWCUI.Blazor` to that feed; framework dependencies retain their own source.
- `CatalogCompile.cs.in` directly references every public Md type in the base
  library: components, declarations, enums, typed events, binding and prerender
  contracts. Missing types or Experimental diagnostics fail compilation. At
  startup, the list must exactly match the installed assembly's exported Md
  types (currently 344), so additions cannot silently escape the probe.
- The app includes ordinary Razor bindings, typed callbacks, data records and
  methods in `PackedCatalog.razor.in`. No repository source or project reference,
  `NoWarn`, warning pragma or suppression attribute is allowed in its inputs.
  Publish treats compiler and trim warnings as errors. This Server smoke does
  not itself exercise WebAssembly trimming.
- The unchanged baseline README examples compile through the existing extractor.
  Complete `razor server-catalog` examples with an `@code` block compile only in
  this Server app. Partial fragments remain illustrative and do not claim a
  runnable standalone page or WebAssembly support.
- The real browser uses the published app and packaged static assets. It checks
  attachment and Server runtime, then physical pointer or keyboard interaction
  and observable managed/DOM results. It does not inject synthetic library
  events, expose test seams, or replace the transport.

| Semantic family | Bounded interaction |
| --- | --- |
| Baseline form | Text, checkbox and select edits; submit and authoritative model reset |
| Actions | FAB activation and one typed callback |
| Selection | Switch binding and segmented selection |
| Text input | Search query binding and Enter command |
| Numeric input | Number-field commit and model value |
| Pickers | Localized date edit and invariant date binding |
| Keyed collections | Accordion expansion and bound key |
| Navigation | Navigation-tab activation callback |
| Overlays | Dialog opening, Escape dismissal, binding and completed exit |
| Menus | Anchored menu opening and item command |
| Feedback | Snackbar typed show/hide methods and action callback |
| Presentation | Meter updates in the accessible DOM |
| Tables | Sort proposal, application row order and accessible sort state |
| Charts | Canvas point click and typed point notification |
| Hierarchy | Organization-tree keyboard selection and managed notification |

## Evidence and limits

The runner prints its fresh evidence directory and writes `catalog-result.json`
with input package SHA-256/version, exact fixture/README/helper hashes, SDK,
profile, command outcomes and UTC times. It retains the private package feed,
restored app, publish output, logs and `catalog-browser-result.json`. The browser
report includes engine versions, per-family results, console/page errors and
failed HTTP responses; failures include screenshots. A browser failure exits
nonzero. A compile-only success records browser status as `not-run`.
With `--prerender`, the report additionally records the SSR package digest and
Node configuration. Per-engine initial HTML, pre-bootstrap screenshots and
initial-markup/host-retention results accompany the existing family results.
`--compile-only` does not verify prerender HTML or browser activation.

While new packages are being prepared, run only the consumer's CLI/template and
synthetic HTML-parser tests and syntax checks:

```sh
python3 -B packages/blazor/consumer/test_run_catalog.py
node --test packages/blazor/consumer/catalog-prerender.test.mjs
node --check packages/blazor/consumer/browser-catalog.mjs
python3 -B packages/blazor/consumer/run-catalog.py --help
```

These checks do not install, publish or execute a candidate application and
cannot produce candidate qualification evidence.

These reports describe only the supplied bytes and executed checks. They do not
satisfy or impersonate the exhaustive CI/manual qualification schema. A prior
`.6` run remains historical evidence and must not be renamed as an rc.1 result.
The parent delivery must run package/symbol/source audits and the required exact
candidate integration matrix, including optional SSR consumers against the exact
matching package pair. The [local delivery procedure](../../../docs/blazor-prerelease-validation.md)
retains the 5% steady 30-minute memory threshold and separate cold JIT evidence.

The smoke samples families; it does not exercise every public member, all
components, all hosting modes, CSP/path-base combinations, long-running memory,
physical devices or manual assistive technology. Advanced slots, exported JS
engine references, chart export and editable virtualization remain deferred.
