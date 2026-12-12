/**
 * Keep a newly navigated document out of the compositor until its current
 * theme and component are installed. Visibility preserves viewport geometry.
 */
export function initializePreviewFrame(frame, { tag, isCurrent, onDocument, onReady, onVisible, onError }) {
  frame.style.visibility = 'hidden';
  frame.inert = true;
  frame.setAttribute('aria-busy', 'true');
  frame.addEventListener('load', async () => {
    const doc = frame.contentDocument;
    const current = () => isCurrent() && frame.isConnected && frame.contentDocument === doc;
    if (!current()) return;
    try {
      // Apply the current theme before waiting for the lazy component runtime.
      // Theme changes during that wait can now update this document as usual.
      onDocument(doc);
      await frame.contentWindow.customElements.whenDefined(tag);
      if (!current()) return;
      onReady(doc);
      await Promise.all([...doc.querySelectorAll('#preview-content *')].map(element => element.componentOnReady?.()));
      if (!current()) return;
      frame.style.visibility = '';
      frame.inert = false;
      frame.removeAttribute('aria-busy');
      onVisible?.(doc);
    } catch (error) {
      if (current()) onError(error);
    }
  }, { once: true });
}

// Keep the last painted document in place. Moving an iframe to another
// container reloads its document, even when both containers are connected.
export function mountPreviewFrame(root, frame) {
  let scene = root.querySelector('.canvas-viewport-scale');
  if (!scene) {
    const shell = document.createElement('div');
    shell.className = 'canvas-viewport-shell';
    scene = document.createElement('div');
    scene.className = 'canvas-viewport-scale';
    shell.append(scene);
    root.replaceChildren(shell);
  }
  // Fast navigation can supersede an unfinished load. Keep at most one
  // outgoing preview and one pending preview, with a single active frame ID.
  scene.querySelector('iframe[aria-busy]')?.remove();
  const outgoing = scene.querySelector('iframe');
  if (outgoing) {
    outgoing.removeAttribute('id');
    outgoing.inert = true;
    outgoing.setAttribute('aria-hidden', 'true');
    frame.dataset.autoHeight = outgoing.dataset.autoHeight || '';
  }
  scene.append(frame);
}
