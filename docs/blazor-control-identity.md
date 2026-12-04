# Blazor Control identity

Every Md component claims a scoped identity synchronously before its first asynchronous initialization work. Every Shell render carries `data-awc-id` (32 lowercase hexadecimal GUID digits), `data-awc-kind` (the initially captured Core tag), and `data-awc-mode="shell"`. Identity stays fixed for that component instance; disposal releases its live ownership.

The key input is the component CLR full name followed by the first available source:

1. `|id:<attribute text>`
2. `|name:<attribute text>`
3. `|path:<declaring type>:<member chain>`
4. `|type`

Only the first ParameterView supplies attributes. Attribute names ignore case; attribute values preserve case and use invariant conversion when non-string. Null/empty values are absent. Unrelated parameters are never formatted. Neither `@key` nor `InputBase.NameAttributeValue` participates. Attribute text is used to calculate the key digest; retained keys, persisted maps, and diagnostics contain no id/name text or field values. The claim's canonical-key identifier is the FNV-1a 64-bit UTF-8 digest, formatted as 16 lowercase hex digits.

Member paths preserve names from the constant/static root, omit compiler-generated closure names, unwrap conversions, and represent each indexer as `[]` without its index. A method call such as `Model().Tail` has no member path and falls back to type. The component type in the digest uses its concrete CLR full name, including closed generic arguments. Diagnostic and member-path declaring type names still omit generic arguments and use `+` for nested types. The fixture `packages/blazor/protocol/fixtures/identity/member-paths.json` pins the grammar. MdComponentBase has no bound-pair path source yet.

Use a stable, distinct `id` or `name` for same-path siblings whose initialization order or membership can change. A repeated loop binding such as `item.Text` shares one key and restores positionally. The allocator cannot infer a collection item's business identity from its value or index. Duplicate live interactive ids warn even across different component types.

## Restoration and verdicts

Only prerender claims beneath an interactive boundary enter persisted maps. Static SSR controls still get fresh GUIDs but neither persist nor advance island ordinals. Server and Auto claims enter `awc:control-identity:server`; WebAssembly and Auto enter `awc:control-identity:webassembly`. An interactive runtime takes only its map. Persistence includes only live prerender claims, in surviving claim order; disposal removes a claim before a replacement is persisted.

There is no reliable island discriminator available to this allocator. If any live Auto claim shares a digest with a live explicit Server or WebAssembly claim, that digest is omitted from **both** runtime maps. This includes an opposite-runtime map that otherwise appears Auto-only: new or shifted claims there could still take the wrong GUID. Such controls receive fresh interactive identities and intentionally cannot adopt their prerender identity. Unrelated distinct keys continue to restore. Removing the conflicting prerender claim before persistence removes that ambiguity.

At the first interactive Md claim, the allocator registers a restoring callback with updates enabled. Each delivered runtime map opens a window with fresh per-key ordinals, after evaluating any previous open window. A delivery without that map changes nothing. No map or an unknown version gives fresh identities without opening a window. A scope whose first Md claim occurs after the framework cleared restored state cannot restore it.

A key's k-th claim takes its k-th entry while the window is open. An already-live owner prevents reuse of that GUID. Fresh claims and unclaimed entries do not shift the relative-rank comparison. The window closes on the first render callback of the specific claim that exhausted its map, or at its ceiling. An acknowledgement for an earlier Server render batch, or a later fresh claim, cannot close it. A late claim cannot take an orphan left by a closed window.

Configure the ceiling in both host projects:

```csharp
builder.Services.AddAwcBlazor(options =>
    options.IdentityRestoreCeiling = TimeSpan.FromSeconds(5));
```

The default is five seconds, with the same inclusive 1 ms through `int.MaxValue` ms validation as other ceilings. It is a .NET timer and is never written into `awc-config`. Scope disposal cancels the timer without reporting closure.

`ControlIdentity.Verdict` completes as Fresh, Restored, or Flagged; pending window verdicts resolve at closure and disposal cancels unresolved verdicts. Flagging retains identities and adopted hosts. Story 2.5 owns admission of pre-attach Edits: only an unflagged closed-window claim admits one; a flagged claim reports it superseded while leaving its Draft visible as unsaved input for the next Edit. Draft keys remain Story 2.7, circuit resume Story 3.12, interop connect/duplicate Story 1.17, and host re-adoption Story 2.9.

## Diagnostics

All three diagnostics use `Awc.Blazor.Components` and contain identifiers/counts only:

| ID | Name | Level | Meaning |
| --- | --- | --- | --- |
| AWC1008 | ControlIdentityUnstable | Warning | `count`: an entered key has different entry/claim counts; `position`: a shared key's restored rank differs from its entry rank among claimed entries; `late`: a claim arrived after closure with an orphan for its key. Set an explicit id/name. |
| AWC1009 | DuplicateControlId | Warning | Live interactive claims share an id; reported once per id digest while at least one of those claims remains live, without its text. |
| AWC1010 | ControlIdentityWindowClosed | Debug | Persisted entry count, total window claims, and flagged-key count. |

A key with entries but no claims is silent; so is a fresh key with no entries. A window reports an unstable key once at close, and a later orphan claim reports `late` once. Type and member-path registry argument kinds are library-only; the script diagnostic argument rules are unchanged.

## Persistence and supported APIs

The map is exactly `{"v":1,"keys":["<16-hex>"],"entries":[[0,"<32-hex>"]]}` in prerender claim order. It contains only a version, digests, key indexes, and GUIDs. Its required bound is 42 bytes per control plus 19 bytes per key plus 30 bytes per map, before framework encoding. The measured 203-control/four-key map uses 8,021 bytes against an 8,632-byte bound.

Server component state is protected by the framework; WebAssembly state, including Auto's WebAssembly map, is readable in page source. Key digests are identifiers, not encryption; do not encode secrets in id/name attributes.

Released controls leave the live ordinal and duplicate-warning tables once the
last claim for the key leaves. Interactive draft eligibility also keeps a
separate history of at most 4,096 explicit-ID TextField digests that have
issued ordinal zero. A later claim can reuse that digest for draft recovery
only if it restores a persisted identity. If the history fills, fresh
TextFields still bind and render. Only restored claims can recover
drafts in that allocator until a new scope starts.

The spec's assumed byte methods are internal in ASP.NET Core 10.0.15. The implementation instead uses public `PersistAsJson<JsonElement>` and `TryTakeFromJson<JsonElement>` around the Utf8JsonWriter/Utf8JsonReader codec. JsonElement preserves the exact v1 object without an extra string/base64 envelope. There is no UnsafeAccessor, private reflection, source-generated serialization context, or new dependency. Narrow IL2026 suppressions apply only to the built-in JSON DOM converter, which requires no reflected application-model members. Exact persisted-byte parity is tested through the real persistence manager. Trimmed Release publish and real published WebAssembly restoration were exercised.

## Measured Laboratory results

2026-11-27: all 42 identity scenario/engine pairs passed against the trimmed published Laboratory using public JSON persistence. Each row below gives **per-engine** counts; Chromium, Firefox, and WebKit all produced the same result. Auto-cold slows `.wasm` and `dotnet*.js` by two seconds; Auto-warm visits WebAssembly first. Each run attaches JSON containing the two identity snapshots, structured logs, runtime, counts, and (for many) state size/shape checks.

| Case | Mode | Restored | Swapped | Fresh | Reported controls | False-positive controls |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| stable | server | 28 | 0 | 0 | 0 | 0 |
| stable | wasm | 28 | 0 | 0 | 0 | 0 |
| stable | auto-cold | 28 | 0 | 0 | 0 | 0 |
| stable | auto-warm | 28 | 0 | 0 | 0 | 0 |
| deferred | server | 26 | 2 | 0 | 22 | 20 |
| deferred | wasm | 26 | 2 | 0 | 22 | 20 |
| deferred | auto-cold | 26 | 2 | 0 | 22 | 20 |
| deferred | auto-warm | 26 | 2 | 0 | 22 | 20 |
| interactive-only | server | 8 | 20 | 1 | 23 | 2 |
| interactive-only | wasm | 8 | 20 | 1 | 23 | 2 |
| interactive-only | auto-cold | 8 | 20 | 1 | 23 | 2 |
| interactive-only | auto-warm | 8 | 20 | 1 | 23 | 2 |
| many | wasm | 203 | 0 | 0 | 0 | 0 |
| many | auto-warm | 203 | 0 | 0 | 0 | 0 |

Reported means a control's key was named by an unstable-key diagnostic. False positive means that control restored its own identity but its key was flagged. These are conservative positional diagnostics, not refusals: deferred swaps the two type-only identities, while the correctly restored loop's changed relative rank also flags its key. Interactive-only deliberately inserts an extra `item.Text` first, shifting loop identities; the two correctly restored type-only controls also receive a position warning. Stable closes at 28 persisted / 28 claimed / 0 flagged in every mode and engine, with no identity warning.

The text-field prerender fixture is compared to a real bUnit render. The interactive contract fixture combines the real interactive Shell with the retained prerender host transferred by the harness; it does not claim bUnit executes the separately owned JavaScript adoption implementation. The checkbox/label fixture is contract-only until Story 4.5.

No browser engine was omitted. The broader case matrix, enhanced-navigation browser scenarios, circuit resume, hot reload, and actual Edit admission are not qualified by this story. Existing-suite verification and any outstanding scope conflicts are recorded in the spec's Implementation Notes.

Verification at handoff: 356 Node tests, 440 .NET tests plus 10 binding protocol tests, both generator checks, and ownership/contributor checks passed. The solution build had zero warnings/errors. The complete integrated browser/pack suite containing concurrent 1.12 work was not rerun by this worker; the 42 published identity pairs above are the measured browser evidence. The bridge SHA-256 remains `2b71e694d61810abe17a8e37f15dad9c2719f4eb24c8e4bfd10e939fe86bfb10`. The public DOM adapter uses two narrowly justified IL2026 suppressions; NativeAOT and framework versions other than 10.0.15 are not qualified here.
