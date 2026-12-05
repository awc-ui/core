// The parent controls only presentation. Razor owns content and component state.
export const channel = 'awc-blazor-preview';
export const colorTokens = Object.freeze([
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'surface', 'on-surface', 'surface-variant', 'on-surface-variant',
  'surface-container', 'surface-container-lowest', 'surface-container-low',
  'surface-container-high', 'surface-container-highest', 'surface-dim', 'surface-bright',
  'outline', 'outline-variant', 'background', 'on-background', 'inverse-surface'
].map(name => `--md-sys-color-${name}`));
const allowedColors = new Set(colorTokens);
const hexColor = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function validateParentOrigin(value) {
  if (typeof value !== 'string' || value.length > 256) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol)
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && url.origin === value ? value : null;
  } catch { return null; }
}

export function validateConfiguration(event, parentWindow, parentOrigin, tag) {
  if (!parentOrigin || event.source !== parentWindow || event.origin !== parentOrigin) return null;
  const data = event.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)
      || data.channel !== channel || data.type !== 'configure' || data.tag !== tag
      || !['light', 'dark'].includes(data.mode) || !['ltr', 'rtl'].includes(data.direction)) return null;
  const tokens = data.tokens ?? {};
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) return null;
  const entries = Object.entries(tokens);
  if (entries.length > colorTokens.length || entries.some(([name, value]) =>
    !allowedColors.has(name) || typeof value !== 'string' || value.length > 9 || !hexColor.test(value))) return null;
  return { mode: data.mode, direction: data.direction, tokens: Object.fromEntries(entries) };
}

export function connect(root, options) {
  const parentOrigin = validateParentOrigin(options.parentOrigin);
  const parentWindow = window.parent;
  const embedded = parentWindow !== window;
  const html = document.documentElement;
  let disposed = false, ready = false, failed = false, pendingFrame = 0, lastHeight = 0;
  const deadline = performance.now() + 30_000;

  function post(type, extra = {}) {
    if (!disposed && embedded && parentOrigin) parentWindow.postMessage({
      channel, type, tag: options.tag, version: options.version, ...extra
    }, parentOrigin);
  }
  function height() {
    // Report intrinsic content, not the iframe viewport: a parent may grow AND shrink it.
    const content = root.firstElementChild?.getBoundingClientRect().height ?? 0;
    const style = getComputedStyle(root);
    const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const minimum = root.dataset.family === 'Overlays' ? 480 : 360;
    return Math.min(1600, Math.ceil(Math.max(minimum, content + padding)));
  }
  function apply(config) {
    html.dataset.theme = config.mode;
    html.dataset.mode = config.mode;
    html.style.colorScheme = config.mode;
    html.dir = config.direction;
    root.dataset.mode = config.mode;
    root.dataset.theme = config.mode;
    root.dir = config.direction;
    for (const token of colorTokens) { html.style.removeProperty(token); root.style.removeProperty(token); }
    for (const [name, value] of Object.entries(config.tokens)) { html.style.setProperty(name, value); root.style.setProperty(name, value); }
  }
  apply({ mode: options.mode === 'dark' ? 'dark' : 'light', direction: options.direction === 'rtl' ? 'rtl' : 'ltr', tokens: {} });

  function fail(message) {
    if (failed || disposed) return;
    failed = true;
    root.dataset.previewState = 'error';
    post('error', { message: message.slice(0, 256) });
  }
  function inspect() {
    pendingFrame = 0;
    if (disposed || failed) return;
    if (!root.isConnected) { dispose(); return; }
    const error = root.querySelector('[data-preview-error]');
    const connectionError = document.getElementById('blazor-error-ui');
    if (error || (connectionError && getComputedStyle(connectionError).display !== 'none')) {
      fail(error ? error.textContent.trim() : 'The Blazor connection stopped. Reload the preview.');
      return;
    }
    if (!ready) {
      const shells = [...root.querySelectorAll('awc-shell')];
      const attached = root.dataset.interactive === 'true' && shells.length > 0
        && shells.every(shell => /\battached\b/.test(shell.getAttribute('data-awc-ready') || ''));
      if (!attached) {
        if (performance.now() > deadline) fail('The Blazor component did not become ready. Reload the preview.');
        else schedule();
        return;
      }
      ready = true;
      root.dataset.previewState = 'ready';
      lastHeight = height();
      post('ready', { height: lastHeight });
    }
    const nextHeight = height();
    if (nextHeight !== lastHeight) { lastHeight = nextHeight; post('resize', { height: nextHeight }); }
  }
  function schedule() { if (!pendingFrame && !disposed && !failed) pendingFrame = requestAnimationFrame(inspect); }
  function receive(event) {
    const config = validateConfiguration(event, parentWindow, parentOrigin, options.tag);
    if (!disposed && config) { apply(config); schedule(); }
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(root);
  const changes = new MutationObserver(schedule);
  changes.observe(root, { subtree: true, childList: true, attributes: true });
  const connectionError = document.getElementById('blazor-error-ui');
  if (connectionError) changes.observe(connectionError, { attributes: true });
  window.addEventListener('message', receive);
  window.addEventListener('pagehide', dispose, { once: true });
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(pendingFrame);
    resize.disconnect();
    changes.disconnect();
    window.removeEventListener('message', receive);
    window.removeEventListener('pagehide', dispose);
  }
  schedule();
  return { dispose };
}
