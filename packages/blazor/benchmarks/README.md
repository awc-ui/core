# Blazor form performance benchmark

See [the staged Chromium results](baseline-chromium.md) and [their full distributions](baseline-chromium.csv).

The three variants render the same initial text or current Select option, labels, row counts and options. All use Interactive Server and expose the same managed commit counter. Plain uses an HTML input or Select and a Blazor event. Native Core uses the direct Core modules and one benchmark-specific JS-to-.NET callback per edit. Wrapped uses the product components, binding, and delivery. The native comparison therefore includes Interactive Server and a minimal adapter, with its bytes reported separately. The native benchmark uses declarative option children. The wrapper uses its typed ordered options.

The lab route is `/benchmarks/forms/{plain|core|wrapped}/{text|select}/{count}/{size}`. The isolated benchmark host serves the same route and components without the lab's unrelated head assets or routes. The scratch host links the checkout's Core assets and Blazor libraries. Browser-only is the default. `BenchmarkSsr=true` enables the private provider for the wrapped subset.

## Run from the checkout

Use Node 22 or newer. Install the workspace dependencies and build Core and the Blazor script first. Use the shared build lock when the checkout is shared. Stage and publish the host with an isolated artifacts path.

```sh
bench=$(mktemp -d /private/tmp/awc-bench.XXXXXX)
bash packages/blazor/benchmarks/stage-host.sh "$bench/host"
dotnet publish "$bench/host/BenchmarkHost.csproj" -c Release \
  -p:AwcRepo="$PWD" --artifacts-path "$bench/build" -o "$bench/publish"
(cd "$bench/publish" && dotnet BenchmarkHost.dll --urls http://127.0.0.1:54180)
```

In a separate terminal, use the actual scratch directory from staging.

```sh
node packages/blazor/benchmarks/run.mjs \
  --base http://127.0.0.1:54180 --out "$bench/browser" --plan main --samples 3
```

Stop that host and start a fresh one with `--BenchmarkSsr true` and optionally `--BenchmarkNodePath /path/to/node`. Run the wrapped-only Node pass on that host.

```sh
node packages/blazor/benchmarks/run.mjs \
  --base http://127.0.0.1:54180 --out "$bench/node" --plan ssr --samples 3
node packages/blazor/benchmarks/summarize.mjs \
  "$bench/browser/samples.jsonl" "$bench/node/samples.jsonl" > "$bench/summary.json"
```

Pass `--csv` before the sample files to reproduce the percentile CSV. Use a fresh output directory per run. `--plan smoke` measures one text field and one Select with 10 options across all variants. The full plans measure 1, 10, 50, and 100 text fields and Select at 1×10, 1×50, 1×100, and 10×50 controls × options. Repetitions rotate variant order. Each cold navigation starts in a new browser context, followed by a warm navigation in the same context. The runner opens one measured page at a time and uses Chromium's CDP 40 ms latency, 4 Mbps download, 1 Mbps upload, and 2× CPU slowdown.

## Measurements

- Navigation timings start at the current page's performance time origin. First visible uses the first animation frame where the first row has visible control or readout geometry. Core readiness requires a live editor and hydration for all requested controls. Blazor readiness uses the fixture's interactive-render marker. First-control readiness records the earlier time when the first row alone is ready. The interaction trial waits for every row, including every Shell attachment on wrapped pages, so its baseline remains comparable.
- Text action appends one character. The Core Select opens with ArrowDown and chooses the same option that the HTML Select commits. Select widget mechanics differ. Edit-to-commit begins at the browser event, which makes the commit path comparable. First successful interaction ends when the managed value and single commit are observed in the DOM. Edit-to-next-frame measures a rendering opportunity, with no claim about INP or a screenshot.
- HTML bytes cover the complete decoded document. Gzip bytes are normalized to level 6. The raw rows also record the HTTP content encoding and number of declarative shadow templates.
- Asset network bytes come from CDP, including HTTP overhead counted there. The Core JS total also records Resource Timing transfer, encoded body, and decoded body bytes. The `_framework` runtime bucket is separate from the wrapper bucket. Blazor's product initializer can also load on the other variants through the framework manifest. WebSocket counters measure startup and interaction separately and count payload bytes, without attributing individual SignalR messages to the wrapper.
- Heap and DOM counts are sampled after one interaction and forced Chromium GC. These are live client footprint observations. Server heap, WASM payload, and long-session retention require separate runs.
- The isolated host records queue residence from enqueue to worker dequeue and reports worker exchange from the framed request to the validated reply. The latter includes stdio and Node rendering. The provider also reports end-to-end duration, including both intervals. The completed Host samples feed the reported queue and exchange percentiles. Overloads and incomplete exchanges retain their end-to-end outcomes. The host samples queue depth every 5 ms when the Node provider is enabled, and records the sample count. The sampled peak is a lower bound on the true peak.

The summary uses nearest-rank percentiles, prints the sample count beside each statistic, and preserves failed cells. With three page samples, the p95 is the maximum observed sample. The run is a staged baseline. Budget approval and broader mode/engine qualification are separate.

## Enhanced navigation soak

Start the published laboratory with `--BenchmarkInteropReferences true`. Use a dedicated process for the measurement so other circuits cannot affect the active reference count.

```sh
node packages/blazor/benchmarks/soak.mjs --url http://127.0.0.1:54180 \
  --duration 1800 --interval 4 --warmup 350 --measure-managed \
  --output /tmp/awc-soak-steady.json
```

The runner edits a TextField and navigates between two interactive pages in
the same document. It takes the first checkpoint after 350 full warm-up
cycles, then starts the 30-minute clock. Each checkpoint collects browser
garbage and samples heap, DOM counts, live controls, listeners, and managed
references. The limit is 5% final retained browser heap growth from that
checkpoint, with controls, listeners, and managed references back at
baseline. Record package digests alongside the JSON for release evidence.

Add `--catalog` to exercise catalog server SSR lifetimes in the same document.
Each cycle retains the TextField edit, then visits these existing fixtures before
returning to the same four-Button baseline:

- `/catalog-prerender/numeric-controls-experimental`: commit a German Number Field
  draft with Tab and verify the managed model; both Sliders also attach.
- `/catalog-prerender/md-tabs-experimental`: attach both tab sets, then insert and
  remove a direct `MdTab` declaration.
- `/catalog-prerender/md-data-charts-experimental`: attach all four charts and
  activate Line Chart with Home/Enter, verifying one managed callback.

Every catalog visit verifies DSD in its actual enhanced-navigation HTTP response
and waits for attached controls. Evidence records the routes, SSR profile, verified
visits, and completed actions. The warmup, 30-minute measurement, 5% retained-heap
limit, and document/control/listener/managed-reference checks remain in force.
Use `--catalog` for all three steady-state, cold, and JIT-off runs when comparing
this workload; omitting it preserves the original TextField/Button cycle.

For a cold-phase comparison, run the same package and workload in a fresh
browser with `--warmup 10 --duration 96 --interval 0.8`. Start another fresh
browser with the same options and `--jitless` to investigate V8 JIT
contributions. Report both absolute and percentage growth alongside the
steady-state result. The JIT-off run is a diagnostic with a different
runtime configuration.


With `--measure-managed`, each checkpoint also records the laboratory Server's
estimated managed bytes, total allocated bytes, and process working set.
After a managed collection, it also records heap size, committed bytes,
and fragmentation as of that collection. Compare those counters together
when investigating a rising working set. The ordinary soak forces
collection only in Chromium. The 5% threshold applies to the
post-collection browser heap.


For a separate managed-retention diagnostic, start a dedicated lab process with
`--BenchmarkInteropReferences true --BenchmarkCollectManagedHeap true`. Pass
`--measure-managed --collect-managed-at-boundaries` to collect the managed
heap at the initial and final checkpoints. Compare these managed samples
separately from the ordinary soak. Intermediate checkpoints record the
collection count without forcing collection.

Pass `--capture-browser-heap` on a separate diagnostic run to save Chromium
heap snapshots beside the JSON report after its initial and final checkpoints.
The JSON lists each file and its cycle number. Compare retained object types
and their references in DevTools. Snapshot collection can perturb the heap,
so keep the ordinary soak as the release measurement.

## Chromium chart cache diagnostic

The packed lab also supports a short probe for native Chromium media-query
objects retained after a chart goes away. Use the same Chromium version, the
same workload, and the same settling interval when comparing packages.

```sh
node packages/blazor/benchmarks/chart-cache-probe.mjs \
  --url http://127.0.0.1:54180 --workload wrapped --expect stable --jitless \
  --package-digests /tmp/published-lab/awc-qualification-package-digests.json \
  --output /tmp/awc-chart-cache.json
```

The wrapped workload navigates without a full reload, activates Line Chart
with the keyboard, and replaces it before leaving the page. The `native`
workload remounts Bar Chart with 201 values to include both the accessible
table header and its truncation footer. The probe records browser bytes,
listeners, ownership, and counts of Chromium's internal
`blink::MediaQuerySet` objects after quiescence. It takes two heap snapshots,
so run it separately from the ordinary 30-minute release measurement. Use
`--expect growth` with the original package for a red reproduction or
`--keep-snapshots` to investigate a change in Chromium's heap representation.
