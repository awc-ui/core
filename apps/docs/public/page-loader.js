// The native dialog makes the page inert only while it is actually loading.
// Without JS (or if this script fails), it stays closed.
(() => {
  const loader = document.getElementById('awc-page-loader');
  if (!loader?.showModal) return;
  const lab = document.documentElement.hasAttribute('data-static-laboratory');
  if (lab && !document.documentElement.dataset.theme) {
    try {
      const saved = JSON.parse(localStorage.getItem('awc-component-studio-theme-v1') || 'null');
      if (saved?.mode === 'dark') document.documentElement.dataset.theme = 'dark';
    } catch { /* Storage is optional. */ }
  }

  function ready() {
    if (document.readyState === 'loading') return false;
    if (lab && document.querySelector('#preview-content .load-error, #component-list .load-error')) return true;
    if (!document.querySelector('awc-app-bar.hydrated')) return false;
    if (lab) {
      return !!document.querySelector('#component-frame:not([aria-busy]), #laboratory-guides:not([hidden]) > *');
    }
    return !!document.querySelector('.hero-actions awc-button.hydrated') &&
      !document.querySelector('.home-header awc-button:not(.hydrated), .intro awc-button:not(.hydrated)');
  }
  if (ready()) return loader.remove();

  const observer = new MutationObserver(check);
  const timeout = setTimeout(finish, 8000);
  function finish() {
    clearTimeout(timeout);
    observer.disconnect();
    window.removeEventListener('pagehide', finish);
    window.removeEventListener('error', onError, true);
    document.removeEventListener('DOMContentLoaded', check);
    loader.close();
    loader.remove();
  }
  function onError(event) {
    if (event.target instanceof HTMLScriptElement && event.target.src.startsWith(location.origin + '/')) finish();
  }
  function check() { if (ready()) finish(); }
  loader.addEventListener('cancel', finish, { once: true });
  window.addEventListener('pagehide', finish);
  window.addEventListener('error', onError, true);
  document.addEventListener('DOMContentLoaded', check);
  observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['class', 'aria-busy', 'hidden'] });
  loader.showModal();
  // Share the site's module request and release the overlay if it fails.
  import('/awc-runtime/md3/md3.esm.js').catch(finish);
})();
