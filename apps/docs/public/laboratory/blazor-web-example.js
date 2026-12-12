import { usageSnippet } from './usage-snippets.js';

const csharpString = value => JSON.stringify(String(value)).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const indent = (value, spaces = 2) => value.split('\n').map(line => ' '.repeat(spaces) + line).join('\n');
const imports = 'import "@awc-ui/core/define";\nimport "@awc-ui/core/css/tokens.css";\n';
const boundary = '\n\n<script type="module">\n';

/** Use the very same authored markup, properties, composition and handlers as
 * the HTML tab. Only the known module envelope/imports are removed; user data
 * and JavaScript expressions are never rewritten, parsed as code, or evaluated.
 */
export function blazorWebExample(component, props = {}, options = {}) {
  const htmlExample = usageSnippet(component, props, 'html', options);
  const marker = htmlExample.lastIndexOf(boundary);
  if (marker < 0 || !htmlExample.endsWith('</script>')) throw new Error('The HTML example does not have the expected module envelope.');
  const html = htmlExample.slice(0, marker);
  const moduleSource = htmlExample.slice(marker + boundary.length, -'</script>'.length);
  if (!moduleSource.startsWith(imports)) throw new Error('The HTML example runtime imports have changed.');
  const body = moduleSource.slice(imports.length).trim();
  const version = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(options.coreVersion || '') ? `@${options.coreVersion}` : '';
  const javascript = `// wwwroot/ComponentExample.razor.js
// Core is bundled locally once; this file never fetches a registry or CDN.
const instances = new WeakMap();
const stylesheets = new WeakMap();

function loadStyles(ownerDocument) {
  if (stylesheets.has(ownerDocument)) return stylesheets.get(ownerDocument);
  const loading = new Promise((resolve, reject) => {
    const href = new URL("awc-core.css", ownerDocument.baseURI).href;
    let link = [...ownerDocument.querySelectorAll('link[rel="stylesheet"]')].find(item => item.href === href);
    if (link?.sheet) { resolve(); return; }
    if (!link) {
      link = ownerDocument.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.awcCoreStyles = "";
    }
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener("error", () => {
      stylesheets.delete(ownerDocument);
      link.remove();
      reject(new Error("Build wwwroot/awc-core.css before mounting the example."));
    }, { once: true });
    if (!link.isConnected) ownerDocument.head.append(link);
  });
  stylesheets.set(ownerDocument, loading);
  return loading;
}

// Every query used by the HTML example is scoped to this ElementReference.
// Keeping the source body intact also preserves strings containing selectors.
export async function configure(host, signal) {
  const document = {
    querySelector: selector => host.querySelector(selector),
    querySelectorAll: selector => host.querySelectorAll(selector),
  };
  const registry = host.ownerDocument.defaultView.customElements;
  const customElements = {
    async whenDefined(name) {
      if (signal?.aborted || !host.isConnected) throw new DOMException("Example disposed", "AbortError");
      let timeout;
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("The local AWC runtime does not define " + name + ". Use the same Core version as the Laboratory.")), 15000);
      });
      let abort;
      const canceled = new Promise((_, reject) => {
        abort = () => reject(new DOMException("Example disposed", "AbortError"));
        signal?.addEventListener("abort", abort, { once: true });
      });
      try {
        const definition = await Promise.race([registry.whenDefined(name), deadline, canceled]);
        if (signal?.aborted || !host.isConnected) throw new DOMException("Example disposed", "AbortError");
        return definition;
      } finally { clearTimeout(timeout); signal?.removeEventListener("abort", abort); }
    },
  };
${indent(body)}
}

export async function mount(host, markup) {
  unmount(host);
  if (!host.isConnected) return;
  const controller = new AbortController();
  const instance = { controller, observer: null };
  instances.set(host, instance);
  try {
    const ownerDocument = host.ownerDocument;
    await Promise.all([
      import(new URL("awc-core.js", ownerDocument.baseURI).href),
      loadStyles(ownerDocument),
    ]);
    if (controller.signal.aborted || !host.isConnected) {
      if (instances.get(host) === instance) unmount(host);
      return;
    }
    // The string is generated from inert fixtures and escaped slot text.
    // Blazor owns only the outer host; Core owns the mounted subtree.
    host.innerHTML = markup;
    instance.observer = new MutationObserver(() => {
      if (!host.isConnected) unmount(host);
    });
    instance.observer.observe(ownerDocument.documentElement, { childList: true, subtree: true });
    await configure(host, controller.signal);
  } catch (error) {
    const canceled = controller.signal.aborted;
    if (instances.get(host) === instance) unmount(host);
    if (!canceled && error.name !== "AbortError") throw error;
  }
}

export function unmount(host) {
  const instance = instances.get(host);
  if (!instance) return;
  instance.controller.abort();
  instance.observer?.disconnect();
  instances.delete(host);
  // Disconnecting Core elements releases their observers and local handlers.
  host.replaceChildren();
}
`;
  const code = `@using Microsoft.JSInterop
@using Microsoft.AspNetCore.Components.Web
@implements IAsyncDisposable
@inject IJSRuntime JS
@rendermode @(new InteractiveServerRenderMode(prerender: true))

<div @ref="_host"></div>
@if (_error is not null)
{
    <p role="status">@_error</p>
}

@code {
    private ElementReference _host;
    private IJSObjectReference? _module;
    private bool _disposed;
    private string? _error;
    private const string Markup = ${csharpString(html)};

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender || _disposed) return;
        try
        {
            var module = await JS.InvokeAsync<IJSObjectReference>("import", "./ComponentExample.razor.js");
            if (_disposed) { await module.DisposeAsync(); return; }
            _module = module;
            await module.InvokeVoidAsync("mount", _host, Markup);
        }
        catch (JSDisconnectedException) { }
        catch (JSException error)
        {
            if (!_disposed)
            {
                _error = error.Message;
                await InvokeAsync(StateHasChanged);
            }
        }
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        if (_module is null) return;
        try
        {
            await _module.InvokeVoidAsync("unmount", _host);
            await _module.DisposeAsync();
        }
        catch (JSDisconnectedException) { }
    }
}`;
  const setup = [
    { title: 'Install the Web Component runtime', language: 'bash', description: 'Run in your Blazor application. Use one AWC Core version for the application; do not combine this bundle with a different version registered by MdHead.', code: `npm install --save-exact @awc-ui/core${version}\nnpm install --save-dev esbuild` },
    { title: 'awc-core.entry.js', language: 'javascript', description: 'Save this build entry in the application root. The CSS import is bundled into awc-core.css.', code: imports.trim() },
    { title: 'Build the local runtime', language: 'bash', description: 'This creates wwwroot/awc-core.js and wwwroot/awc-core.css. Save the companion JavaScript file below in wwwroot; the Razor component loads both local runtime assets automatically. The map loader excludes source maps from Stencil’s lazy-import glob.', code: 'npx esbuild awc-core.entry.js --bundle --format=esm --outfile=wwwroot/awc-core.js --loader:.map=empty' },
  ];
  return {
    code, javascript, setup, html,
    description: 'Razor and JavaScript for the current component configuration, including content, styles and chart data. Save both files below and build the local Core runtime once.',
  };
}
