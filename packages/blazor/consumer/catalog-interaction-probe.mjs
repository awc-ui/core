// Consumer qualification only. No hooks are shipped in either NuGet package.
export async function observeCatalogInteractions(page) {
  await page.evaluate(() => {
    if (window.__awcCatalogInteractions) return;
    const records = [];
    const active = () => {
      const chain = [];
      for (let node = document.activeElement; node; node = node.shadowRoot?.activeElement) {
        chain.push({ tag: node.localName, id: node.id, value: node.value });
      }
      return chain;
    };
    const snapshot = () => {
      const number = document.querySelector('awc-number-field');
      const field = number?.shadowRoot?.querySelector('awc-text-field');
      const input = field?.shadowRoot?.querySelector('input');
      const search = document.querySelector('awc-search');
      return {
        at: performance.now(), active: active(),
        number: { value: number?.value, draft: number?.getAttribute('data-awc-number-draft'),
          fieldValue: field?.value, nativeValue: input?.value, connected: input?.isConnected },
        search: { value: search?.value, open: search?.open, nativeValue: search?.shadowRoot?.querySelector('input')?.value },
        outputs: Object.fromEntries([...document.querySelectorAll('output[id]')].map(node => [node.id, node.textContent])),
      };
    };
    const record = event => {
      const path = event.composedPath();
      if (event.type !== 'change' && !path.some(node => ['AWC-SEARCH', 'AWC-NUMBER-FIELD'].includes(node?.tagName))) return;
      const origin = path[0];
      records.push({ type: event.type, trusted: event.isTrusted, origin: origin?.localName,
        originValue: origin?.value, key: event.key, inputType: event.inputType,
        data: event.data, isComposing: event.isComposing, defaultPrevented: event.defaultPrevented,
        detail: event instanceof CustomEvent ? event.detail : undefined, ...snapshot() });
      if (records.length > 200) records.shift();
    };
    for (const type of ['focus', 'blur', 'focusin', 'focusout', 'beforeinput', 'input',
      'compositionstart', 'compositionupdate', 'compositionend', 'keydown', 'keyup', 'mdInput', 'mdChange', 'mdSearch']) {
      document.addEventListener(type, record, true);
    }
    // Native change does not compose across the nested text field shadow root.
    document.querySelector('awc-number-field')?.shadowRoot?.querySelector('awc-text-field')
      ?.shadowRoot?.querySelector('input')?.addEventListener('change', record, true);
    window.__awcCatalogInteractions = { records, snapshot };
  });
}

export function observeCatalogSockets(page) {
  const frames = [];
  page.on('websocket', socket => {
    for (const direction of ['framesent', 'framereceived']) socket.on(direction, ({ payload }) => {
      frames.push({ direction, at: Date.now(), url: socket.url(),
        opcode: typeof payload === 'string' ? 1 : 2,
        data: typeof payload === 'string' ? payload : payload.toString('base64') });
      if (frames.length > 256) frames.shift();
    });
  });
  return () => [...frames];
}

export async function catalogInteractionDiagnostics(page) {
  return page.evaluate(() => ({
    snapshot: window.__awcCatalogInteractions?.snapshot(),
    events: window.__awcCatalogInteractions?.records ?? [],
    searchFocusGate: window.__awcCatalogSearchFocus?.state,
  }));
}

export async function deferSearchFocusUntilNumberFocus(page) {
  await page.evaluate(() => {
    const request = window.requestAnimationFrame;
    const cancel = window.cancelAnimationFrame;
    const held = new Map();
    const state = { scheduled: 0, released: 0, cancelled: 0, handoffs: 0, events: [] };
    const record = kind => state.events.push({ kind, at: performance.now(),
      snapshot: window.__awcCatalogInteractions?.snapshot() });
    const requestHook = callback => {
      const source = Function.prototype.toString.call(callback);
      // Fail closed at the assertion below if Core changes this callback shape.
      // All rendering/reveal/other-control frames retain their normal schedule.
      if (!source.includes('openFocusRaf') || !source.includes('focusInitialTarget')) {
        return request.call(window, callback);
      }
      state.scheduled++;
      const id = request.call(window, () => record('natural-frame-withheld'));
      held.set(id, callback);
      record('scheduled');
      return id;
    };
    const cancelHook = id => {
      if (held.delete(id)) { state.cancelled++; record('cancelled'); }
      return cancel.call(window, id);
    };
    const handoff = event => {
      if (!event.composedPath().some(node => node?.localName === 'awc-number-field')) return;
      state.handoffs++;
      record('number-focused');
      // Playwright fill focuses/selects before its separate native insertText.
      // Exercise precisely that gap, without sleeping or refocusing the editor.
      queueMicrotask(() => {
        for (const [id, callback] of held) {
          held.delete(id);
          cancel.call(window, id);
          state.released++;
          record('release-before-insert');
          callback(performance.now());
          record('released');
        }
      });
    };
    window.requestAnimationFrame = requestHook;
    window.cancelAnimationFrame = cancelHook;
    document.addEventListener('focusin', handoff, true);
    window.__awcCatalogSearchFocus = { state, dispose() {
      document.removeEventListener('focusin', handoff, true);
      for (const id of held.keys()) cancel.call(window, id);
      held.clear();
      if (window.requestAnimationFrame === requestHook) window.requestAnimationFrame = request;
      if (window.cancelAnimationFrame === cancelHook) window.cancelAnimationFrame = cancel;
    } };
  });
  return () => page.evaluate(() => window.__awcCatalogSearchFocus?.dispose());
}
