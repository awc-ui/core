# Browser-only Content Security Policy

The clean consumer of Awc.Blazor 1.1.0-beta.44 passed enforcing HTTP CSP
checks in Chromium, Firefox, and WebKit using .NET SDK 10.0.404.
`MdTextField`, `MdCheckbox`, `MdSelect<TValue>`, and `MdButton` were visible
without JavaScript, applied their Core styles after activation, and submitted a
bound form. Full navigation covered Server, WebAssembly, Auto cold with Server,
and Auto warm with WebAssembly. Enhanced navigation exercised Server,
WebAssembly, and warm Auto in the same document. These checks use the
Browser-only provider.

## Host response policy

Generate one cryptographically random nonce per HTML response. Put the same nonce in the response header, the host's import map, and MdHead.

```razor
<ImportMap nonce="@responseNonce" />
<MdHead Nonce="@responseNonce" />
```

Keep the import map after `<base>` and before MdHead. The following is the host policy tested in Server mode. It is shown on multiple lines for readability.

```text
default-src 'none';
base-uri 'self';
object-src 'none';
frame-ancestors 'none';
script-src 'self' 'nonce-{responseNonce}';
script-src-attr 'none';
style-src 'self';
style-src-attr 'none';
connect-src 'self';
font-src 'self';
img-src 'self' data:;
worker-src 'self';
manifest-src 'self';
form-action 'self'
```

Add `'wasm-unsafe-eval'` to `script-src` for WebAssembly and Auto. Removing it prevented actual Blazor WebAssembly activation on all three engines even though the modules downloaded. Removing the import-map nonce produced an enforced inline script violation in all three engines. The host HTML used the import map as its only inline script. [Blazor CSP guidance](https://learn.microsoft.com/en-us/aspnet/core/blazor/security/content-security-policy?view=aspnetcore-10.0)

The Server and Auto templates also returned Blazor's default `frame-ancestors 'self'` policy for Interactive Server. The host's `frame-ancestors 'none'` continued to apply. Same-origin SignalR connected under `connect-src 'self'` on the tested loopback host. [Blazor SignalR guidance](https://learn.microsoft.com/en-us/aspnet/core/blazor/fundamentals/signalr?view=aspnetcore-10.0)

The stock template's navigation menu includes a host-owned inline `onclick`. Firefox reported a `script-src-attr` violation for it. The qualified consumer moved that handler into a same-origin external script and kept `script-src-attr 'none'`.

## Core stylesheet fallback

All four controls used constructable stylesheets after activation on all three tested engines. Their Browser-only prerendered HTML contained neither inline style attributes nor style blocks. Core's live CSSOM writes can appear as style attributes in the activated DOM under this policy.

A separate probe forced the stylesheet fallback by disabling `CSSStyleSheet.replaceSync`. Core then inserted a shadow `<style>` element. The strict policy blocked it on all three engines and the field lost its Core layout. For deployments that require this runtime fallback, add the same response nonce to `style-src` and supply it to Stencil before Core upgrades. Keep `style-src-attr 'none'`.

```razor
<meta name="csp-nonce" content="@responseNonce" />
```

The tested style directive in that configuration was `style-src 'self' 'nonce-{responseNonce}'`. All three forced-fallback probes regained the Core layout with no violations. MdHead forwards its nonce to its own external assets. The Stencil meta supplies the nonce for its runtime style elements. [Stencil runtime style handling](https://github.com/ionic-team/stencil/blob/main/src/runtime/styles.ts)

The forced stylesheet fallback evidence is specific to TextField. The optional
SSR provider serializes Core style blocks and uses a separate
[tested policy](../packages/blazor/src/Awc.Blazor.Ssr/README.md#content-security-policy).
