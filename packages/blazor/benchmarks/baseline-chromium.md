# Story 6.4 staged performance baseline

Chromium 151.0.7922.34 on Apple M3 Max, Darwin 24.6.0 (macOS), arm64. .NET 10.0.15 Interactive Server and Node v22.22.0. Viewport 1280 × 900, CDP 40 ms latency, 4 Mbps down, 1 Mbps up, and 2× CPU slowdown. One measured page at a time.

Browser-only completed **144/144** navigations. The private Node SSR configuration completed **48/48** wrapped navigations. Each completed navigation verified exactly one managed commit. Three cold and three warm samples ran per cell. For page metrics, p95 is the maximum of three samples per cell. The Node stage warmed the provider before counting samples.

The Browser-only matrix compares plain Blazor, native Core with one small managed bridge, and the wrapper in the same published host. The Node pass is wrapped-only. It used a separate publish with the same shipped bridge, Core component entry points, and worker script. The [hash manifest](baseline-chromium-environment.json) identifies each publish.

Native Core and wrapped text started with the same value, and the plain, native Core, and wrapped Selects started on the same option. Each measured text edit appended one character. Each Select changed to Option 0001. An exploratory run using the End key was discarded because long pages moved the viewport instead of placing the text caret reliably. The retained run placed the caret explicitly before sending the same key.

## Browser-only cold examples

Timings are p50 / p95 in milliseconds. HTML is complete decoded bytes / normalized gzip level 6 bytes at p50. Core JS, .NET runtime, and wrapper transfer distributions for every cell are in the CSV.

| Case | Variant | HTML raw / gzip (B) | First visible (ms) | First successful interaction (ms) | Edit to commit (ms) |
|---|---|---:|---:|---:|---:|
| 1 text field | plain | 52,453 / 10,632 | 109.3 / 116.3 | 507.8 / 567.4 | 10.2 / 18 |
| 1 text field | core | 52,710 / 10,689 | 357.2 / 364.9 | 586.1 / 594.5 | 15.6 / 17.3 |
| 1 text field | wrapped | 54,595 / 11,433 | 132.3 / 134.4 | 644.2 / 685.1 | 20.3 / 37 |
| 100 text fields | plain | 67,085 / 11,962 | 106 / 108.5 | 610.3 / 625.3 | 33.7 / 35.1 |
| 100 text fields | core | 66,252 / 11,734 | 392.2 / 393.9 | 722.9 / 736.6 | 13.1 / 18.9 |
| 100 text fields | wrapped | 125,920 / 20,606 | 140.8 / 142.7 | 939.6 / 944.9 | 24.3 / 29.6 |
| 1 Select × 100 | plain | 56,390 / 11,292 | 105.1 / 105.4 | 519.9 / 522 | 11.9 / 14.3 |
| 1 Select × 100 | core | 59,528 / 11,400 | 511.7 / 514.5 | 977.7 / 987.1 | 44.7 / 53.1 |
| 1 Select × 100 | wrapped | 63,732 / 12,405 | 134.2 / 135.9 | 1,082.5 / 1,085.1 | 53.3 / 55.1 |
| 10 Selects × 50 | plain | 73,396 / 11,348 | 113 / 114.4 | 613.7 / 620.7 | 12.1 / 18.7 |
| 10 Selects × 50 | core | 87,703 / 11,584 | 583.6 / 588.8 | 1,255.4 / 1,261.8 | 51.5 / 56.6 |
| 10 Selects × 50 | wrapped | 106,238 / 13,345 | 131.8 / 134.2 | 1,231.4 / 1,247.3 | 58.5 / 61.6 |

## Private Node SSR cold results

A navigation can contain both declarative-shadow SSR controls and Browser-only fallbacks. The table counts provider outcomes across the cold navigations. Queue residence is sampled only on settled batches in which every submitted render succeeded, so overloaded batches have no per-render queue percentile. Provider duration includes queue and stdio.

| Case | SSR hosts | Overload fallbacks | Peak queue p50 / p95 | Queue residence p50 / p95 (ms) | Successful provider duration p50 / p95 (ms) |
|---|---:|---:|---:|---:|---:|
| 1 text | 3 | 0 | 1 / 1 | 0.03 / 0.06 | 1.73 / 3.09 |
| 10 text | 30 | 0 | 9 / 9 | 6.77 / 24.72 | 8 / 26.24 |
| 50 text | 99 | 51 | 32 / 32 | — | 24.32 / 46.32 |
| 100 text | 98 | 202 | 32 / 32 | — | 23.07 / 44.15 |
| 1 Select × 10 | 3 | 0 | 1 / 1 | 0.02 / 0.04 | 3.37 / 11.21 |
| 1 Select × 50 | 3 | 0 | 1 / 1 | 0.03 / 0.04 | 5.12 / 6.76 |
| 1 Select × 100 | 3 | 0 | 1 / 1 | 0.03 / 0.03 | 6.14 / 7.36 |
| 10 Select × 50 | 30 | 0 | 9 / 9 | 17.03 / 39.77 | 20.71 / 43.12 |

The full distributions include warm and cold measurements, Core and Blazor readiness, event-to-next-frame timing, transport payload, post-GC browser heap, and asset breakdowns. The bundle paths and every browser observation are retained in the raw runs. See [metric definitions](README.md) and [full distributions](baseline-chromium.csv).

Scope: no Firefox, WebKit, WebAssembly, Auto, server retained-memory, or standalone Node execution-time run. There are no approved performance budgets in this baseline.
