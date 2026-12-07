# Validate the AWCUI.Blazor 1.3.2 candidate

This delivery prepares an installable local candidate; it does not publish it.
Use the exact `AWCUI.Blazor` and `AWCUI.Blazor.Ssr` version `1.3.2` and
record both package SHA-256 digests. The baseline `MdTextField`, `MdCheckbox`,
`MdSelect<TValue>`, `MdButton` and dependent declarations retain Server,
WebAssembly and Auto support, with prerendering enabled or disabled. The
remaining implemented typed catalog supports Interactive Server with optional
prerendering; full initial Core markup requires the matching private SSR provider. No application `NoWarn` or `#pragma` suppression is
part of normal supported use.

Earlier `Awc.Blazor` / `Awc.Blazor.Ssr` rc.2 archives and results remain
historical evidence. The new package IDs require a new build and qualification;
none of those older archives or results are renamed. The C# namespace remains
`Awc.Blazor.Components`, and static assets retain `_content/Awc.Blazor/v/...`.

## Minimum local delivery contract

1. Preserve the dirty/untracked source, older packages and laboratory evidence.
   Freeze the exact source snapshot used to build the candidate. Keep both
   package identities in version lockstep. Record the snapshot and asset
   digests and truthful source/symbol provenance; unembedded source must not
   point at a commit that does not contain it.
2. Run the package audit on the final archives, including exact public API,
   private SSR assets and exact dependency, runtime asset digests, browser
   safety, test-hook/seam exclusions and compiler/trim warnings.
3. Run the [catalog delivery consumer](../packages/blazor/consumer/CATALOG-DELIVERY.md)
   against the final base package with prerender disabled and against the matching
   base/SSR pair with `--prerender`, at root and `--base-path /portal`. It creates a clean external NuGet-only app,
   compiles every implemented Md component type without suppressions, publishes
   with warnings as errors, and samples each semantic family in a real browser.
   Run the existing baseline and optional SSR consumers against the exact
   candidate pair for their declared profiles. Retain restore/publish logs,
   runtime configuration, browser results and package digests.
4. Run targeted generator, JavaScript and managed regressions for changed
   declarations or docs. If generated/browser runtime assets changed, execute
   the full declared browser matrix once against the final candidate. Reuse an
   unchanged runtime baseline only after exact content comparison, clearly
   distinguishing comparison evidence from candidate execution.
5. Retain the 5% steady 30-minute browser memory threshold. Keep cold JIT
   diagnostics separate. The `.6` run at
   `/private/tmp/awc-catalog-resweep-2ugmh83i` is historical baseline evidence
   (including its +0.213% steady-memory result), never a renamed candidate run.
6. Review scope, source/symbols, contents and evidence independently. Hand off
   the two candidate archives and their final checksums, executed checks,
   known limitations and any incomplete work. Do not claim a CI, physical
   device or manual accessibility run that did not occur.

The existing exhaustive hosted/manual release verifier below remains available
as a separate contract. It is not a prerequisite for this explicitly approved
minimum local delivery. A bounded smoke is not proof of every member or mode.
Core member deferrals, advanced slots, exported JavaScript engine references,
chart export, editable virtualization and other hosting combinations remain
outside support where deferred. Physical iOS/Android, desktop Safari and manual
screen readers require separate dated results; automated WebKit is not a
substitute for a physical device or Safari run.

## Run the published application

Use the .NET 10 SDK to build a clean Blazor Web App. Install the same exact `AWCUI.Blazor` version in each project that renders AWC components, including the client project in WebAssembly and Auto. Retain your usual package source for Microsoft dependencies.

```sh
dotnet nuget add source /path/to/local-feed --name awc-prerelease
dotnet add package AWCUI.Blazor --version 1.3.2
```

Import `Awc.Blazor.Components` from `_Imports.razor` and call `builder.Services.AddAwcBlazor()` before building the host. Add `<MdHead />` after the document's base and import map. Keep the template's `blazor.web.js` script and add its `defer` attribute. Publish and start the app from its publish directory. The [library setup](../packages/blazor/README.md) includes binding and form examples.

For the baseline and implemented Server catalog Core prerender projections, install the matching `AWCUI.Blazor.Ssr` package in the server project, and use `AddAwcBlazorSsr` there. Use the Node runtime named in the candidate evidence. Keep `AddAwcBlazor` in the client project. Run each check once with the Browser-only provider and once with the SSR provider. To check a path base, use a URL such as `/portal/` and verify that the head, scripts, and styles resolve below that path.

On ASP.NET Core 10.0.15, test route-local WebAssembly or warm Auto with full navigation when you need to verify that each document retains its prerendered control hosts through activation. Test enhanced navigation separately. The packed WebAssembly consumer retained the hosts in Chromium, Firefox, and WebKit after a fresh publish targeting .NET 11.0. Apply `data-enhance-nav="false"` to individual links to repeat the .NET 10 full-navigation check. For same-document navigation on .NET 10, keep a consistently keyed root in the same render mode as the route-local pages. Verify that both the anchor and the incoming Core hosts survive activation. Record the topology alongside the render mode. [Framework state restoration fix](https://github.com/dotnet/aspnetcore/pull/68088)

## Baseline regression procedure

Use a form with the four controls, a separate button that changes a surrounding class and label, and visible output showing the bound model and the last submitted model. Repeat with Interactive Server, Interactive WebAssembly, and Interactive Auto. In Auto, use a new browser profile for the cold visit, allow the WebAssembly download to finish, then visit the same URL again in that profile for the warm visit. Record the active runtime. Repeat with prerendering disabled so the report distinguishes first display from interactive mounting.

| Reported failure | Trigger | Expected with Browser-only prerender | Expected with the SSR provider |
| --- | --- | --- | --- |
| Parent rerender drops Core classes | Edit the field or open Select. Trigger repeated parent renders by changing the form label, class, or unrelated content. Inspect host classes immediately after activation and after each rerender. | Consumer metadata updates. Core retains its hydration and internal classes. Draft, selection, and the active control remain coherent. | The same behavior applies after adoption of the server-rendered Core markup. |
| A stale edit overwrites a newer edit | Use a TextField value contract. Make acceptance of the first edit wait on a release signal, then type a second value and accept it immediately. Release the first edit. Repeat with an authoritative same-value reset while acceptance is pending. | The most recent accepted edit or authoritative reset survives. Each accepted edit commits once. | The same binding behavior applies after adoption. |
| Activation flashes or loses content | Record a filmstrip from before navigation. Delay Core and Blazor independently. Once a control becomes editable, interact with it while delaying the other prerequisite. Repeat with delayed CSS and a failed Core request, then use Retry. | A prerendered readout holds the label and value before upgrade. It preserves layout through activation. A TextField that becomes editable before Blazor attaches retains its draft. Checkbox and Select wait for readiness before accepting interaction. | With the documented CSP and assets available, Core markup is present on the first response. Test draft survival in each readiness order and verify that it retains the expected label and geometry. |

Include a retained and an expired Server circuit if your deployment uses Interactive Server. Repeat submit with mouse, Enter, and `requestSubmit()`, both after acknowledgement and while explicit acceptance is pending. Record what the app committed, what it submitted, and any recovery message. Use the candidate's supported scenarios and limitations when classifying results. An asynchronous application setter that writes an old value after awaiting is itself an authoritative model assignment. Use synchronous model assignment, or the value contract when acceptance must wait.

For the activation filmstrip, compare the last frame before the component can accept input with the first frame after it can. Capture the value, focus and selection, accessible name, control height, and any animation. Initialization should stay motionless. Confirm separately that a subsequent user interaction still animates.

## Optional exhaustive hosted and manual qualification

The following procedure belongs to the existing exhaustive release contract.
It remains available without asserting that this local candidate has completed
it. Keep missing or unexecuted checks visible in the handoff.

### Verify on devices and with screen readers

Run the form on physical macOS Safari, iOS Safari, and Android. Record the device, operating system, browser and date. Use touch and the software keyboard when available. Check typing before activation, pasting, editing with an input method, returning from another page, and submitting while acceptance is pending. Capture whether the keyboard and caret remain usable through activation and reset.

Use NVDA with Firefox on Windows and VoiceOver with Safari on macOS and iOS. Navigate to each control and check the spoken name and visible label, the checkbox's mixed and checked states, the selected option and popup state, and the announcement of help and validation errors. Check that Tab and the assistive technology's equivalent navigation can reach every control. Confirm there is one focus stop per control and that closing Select returns focus to its trigger. Repeat at 200% zoom and record any overlap, clipping, or inaccessible action. Save the manual result with the tested package version and date.

Store the four profile outcomes in a result document using the [qualification results schema](../packages/blazor/qualification/qualification-result.schema.json). Include the SHA-256 digest of each tested NuGet package in `packageDigests`. In `manualChecks`, record the procedure and UTC timestamp for NVDA/Firefox on Windows, VoiceOver/Safari on macOS and iOS, and the physical Android run. Record the 200% zoom result for each screen-reader check.

Run **Build Blazor NuGet candidate** on the candidate commit with the exact
prerelease version. Its qualification job stamps the Core and NuGet versions
together and checks the package SourceLink against that commit. It runs the
browser matrix on the laboratory restored from that exact NuGet pair and
exercises the same pair in clean external consumers. Take the two archives,
the checksum file, and both qualification results from the same
`blazor-qualification` artifact. The workflow does not publish packages.

Run the release verifier against the exact package directory, both CI result
documents, and the dated manual record.

```sh
AWC_BLAZOR_QUALIFICATION_PACKAGES=/path/to/the/packages \
  node packages/blazor/scripts/qualification-report.mjs release \
  /path/to/browser-results.json /path/to/consumer-results.json /path/to/manual-results.json
```


## Record findings and roll back

Record the package version, .NET SDK and runtime, provider, Node version when applicable, render mode, prerender setting, browser and platform, CSP, and path base. Include which scenario failed, the expected and observed values, and a screenshot or short trace using synthetic data.

Keep the prior deployed application artifact and its matching static assets. To roll back, restore that artifact, including the previous exact NuGet versions and server configuration, then restart using the previous worker configuration if applicable. Retain assets for documents still open during the transition. Once the rollback is active, load a fresh document and rerun a binding and submit smoke test.


### Native IME evidence boundary

The catalog startup regression uses trusted Chromium CDP composition updates
and verifies OTP cell text, focus and selection through Core upgrade and
continued composition. It does not qualify the full OS IME end/commit path:
CDP commit attempts produced an untrusted composition-end event or no native
end, and those failed attempts are retained separately. Trusted recorder unit
cases cover canonicalization after composition ends. Test full composition,
confirmation, cancellation and submit with the target operating system/input
method before claiming device-level IME qualification.
