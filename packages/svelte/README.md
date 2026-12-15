# Svelte Web Components and SvelteKit SSR — @awc-ui/svelte

Svelte templates use `awc-*` tags in 2.0, including `<awc-button>` and `<awc-text-field>`. Existing `mdChange` event names stay the same. See the [migration guide](https://awc-ui.dev/guides/migrating-to-awc-prefix/).

`@awc-ui/svelte` supplies types for AWC UI's native custom elements in Svelte
5.57 or later. Property types and custom-event payloads come from the core
declarations.

```bash
npm install @awc-ui/svelte @awc-ui/core
```

For a client-rendered Vite application, load the theme and register the components
you use through static imports. Import the Svelte package's types once:

```ts
// main.ts
import type {} from '@awc-ui/svelte';
import '@awc-ui/core/css/tokens.css';
import '@awc-ui/core/components/awc-text-field';
import '@awc-ui/core/components/awc-button';
```

Then use the native properties and custom events directly:

```svelte
<script lang="ts">
  let name = '';
</script>

<awc-text-field
  label="Project name"
  value={name}
  on:mdInput={(event) => name = event.detail}
></awc-text-field>
<awc-button variant="filled">Create project</awc-button>
```

The `mdInput` payload is inferred as a string, and invalid component property
values are reported by `svelte-check`. Svelte 5 also supports the event-handler
property spelling `onmdInput`. Use `value` plus the component's `mdInput` or
`mdChange` event to synchronize forms; the custom elements do not expose a
Svelte `bind:value` contract.

Use Svelte `class:` directives for dynamic classes on an `awc-*` host:

```svelte
<awc-switch selected={enabled} class:highlighted={highlighted}></awc-switch>
```

Changing a whole `class={...}` value replaces the component's own classes too.
After hydration, this can erase visual state such as a switch's selected thumb
position while its `selected` property remains true. Class directives update
only the named application class. Keep any static `class="..."` value stable,
or put a changing whole class value on an outer wrapper. The SSR helper protects
the initial framework handoff; it does not observe class replacements forever.

`defineCustomElements` remains available from `@awc-ui/svelte` for applications
that deliberately deploy the lazy loader and its runtime chunks. Static component
imports work with Vite's module graph and keep registration limited to the
components you use.

## SvelteKit server-side rendering

Use SvelteKit 2.70.3 or later for the client initialization hook. On the server,
transform the completed HTML response with `renderToString` from
`@awc-ui/core/hydrate`; `createPageTransform` from `@awc-ui/core/ssr/sveltekit`
buffers response chunks until the document is complete.

On the client, create a shared `createSvelteHydration()` instance from
`@awc-ui/core/ssr/sveltekit`. Call `capture()` from `hooks.client.ts`'s `init`
before Svelte hydrates, then call `restore()` in the root layout's `onMount`
before dynamically importing the SSR-capable component entries. This preserves
AWC shadow roots while Svelte claims the surrounding document.

The helper must come from the same AWC UI release as the core components. Follow
the complete [SvelteKit reference app](https://github.com/awc-ui/core/tree/main/apps/example-sveltekit)
and [shared SSR guide](https://awc-ui.dev/frameworks/ssr/) for the server hook and client lifecycle.
