# Blazor binding data-loss boundaries

## App writes after an await

An app can capture an older model value, await work, and assign the captured value after the user has entered a newer draft. Once the earlier value falls outside the acknowledgement window, the Library treats that assignment as an app write and applies it to the control. The draft can be overwritten. While the earlier value is still in the acknowledgement window, the same assignment can be treated as an acknowledgement and leave the draft in place.

Use the Reset/acceptance contract for intentional writes that cross an asynchronous boundary. An ordinary `@bind-Value:after` callback can overlap later callbacks. Any work it does after an await must account for the current model and use the contract when it intends to write.

Story 1.18 exercises the app-write exception with a Razor event that captures `a` and awaits a test-controlled release. The test delivers `ab`, waits for both binding callbacks to complete, and then resumes the app assignment. The expected boundary is that both the model and the native input return to `a`.

NFR-1 lists three other boundaries.

- Circuit expiry. The reconnect scenario must surface the unsaved draft and prevent replay into a new session.
- Page unload before a flush completes. The held submit ends with the document and never replays after navigation. A draft still waiting for acceptance may be lost.
- An abandoned operation whose app code writes later.

## FR-56 qualification evidence

The stale-values Playwright spec covers Server, WebAssembly, Auto cold (Server renderer), and Auto warm (WebAssembly renderer) at 0, 300, and 1000 ms injected round trip. The acceptance test attributes each result to the browser, runtime, latency, and scenario. The Razor lab exposes parent input renders, assignments, callbacks, and command observations. Playwright captures trusted native key and input events, frame values, and request and acknowledgement timestamps for a real, sequenced control Edit. The Server tests delay the actual Blazor WebSocket. The WebAssembly tests delay both sides of the real JS-to-.NET invocation. The callback remainders use a separate clock and are either seeded or explicitly released. The Auto cold fixture holds WebAssembly downloads until the observed Server renderer activates, then releases them. This avoids a race between a locally served WASM bundle and the delayed Server circuit.

For old typing replies and app writes during the acknowledgement window, the same test schedule runs against a Razor-rendered `<input value="@_value">`. This negative control must exhibit stale overwrite. It has no Library channel. Its timeline and the product's measured interop trace are separate evidence attachments in the Playwright report.

From the repository root, run the matrix after the Story 1.17 binding entry point is stable:

```sh
pnpm --filter @awc-ui/blazor exec playwright test md-text-field-stale-values.spec.mjs
```

With concurrent builds, use the shared lock to produce a Release publish in a scratch directory. Then set `AWC_BLAZOR_PUBLISHED_DIR` to that directory and run Playwright without holding the lock. Use dedicated ports via `AWC_BLAZOR_URL` and `AWC_BLAZOR_RENDER_PORT`. The stale-values routes use Browser-only prerendering. If WebAssembly boot files return 404 or fail integrity verification before the lab activates, the run gives no FR-56 evidence for those cases. The field must also expose a visible native editor after attaching. A placeholder that remains at attachment blocks the binding scenario.

The test proxy preserves the published bridge's original integrity digest. It adds the wrapper's digest to the lab document's import map so the browser can verify both modules.

For a focused smoke run, append `--project chromium --grep 'server 0 ms RTT'`. The Playwright report's `FR-56 MdTextField stale values` results and attached JSON provide cell-level evidence for the qualification matrix. A smoke run supplies evidence only for its selected cells.
