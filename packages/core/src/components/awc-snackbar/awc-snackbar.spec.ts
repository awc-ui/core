import { newSpecPage } from '@stencil/core/testing';
import { MdSnackbar } from './awc-snackbar';

describe('awc-snackbar', () => {
  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  async function create(html: string) {
    return newSpecPage({
      components: [MdSnackbar],
      html,
    });
  }

  // ─── Rendering ────────────────────────────────────────────

  describe('rendering', () => {
    it('renders with defaults', async () => {
      const page = await create('<awc-snackbar></awc-snackbar>');
      expect(page.root).toBeTruthy();
      expect(page.root).toHaveClass('md-snackbar');
    });

    it('is not open by default', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root).not.toHaveClass('md-snackbar--open');
    });

    it('renders message text', async () => {
      const page = await create('<awc-snackbar message="File saved"></awc-snackbar>');
      const msg = page.root?.shadowRoot?.querySelector('.md-snackbar__message');
      expect(msg?.textContent).toContain('File saved');
    });

    it('renders action button when action prop is set', async () => {
      const page = await create('<awc-snackbar message="Deleted" action="Undo"></awc-snackbar>');
      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn');
      expect(btn).toBeTruthy();
      expect(btn?.textContent).toBe('Undo');
    });

    it('does not render action button when action is empty', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn');
      expect(btn).toBeNull();
    });

    it('renders close icon button when closeable', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      const close = page.root?.shadowRoot?.querySelector('.md-snackbar__close awc-icon-button');
      expect(close).toBeTruthy();
    });

    it('does not render close icon button by default', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      const close = page.root?.shadowRoot?.querySelector('.md-snackbar__close-btn');
      expect(close).toBeNull();
    });

    it('renders surface element', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__surface')).toBeTruthy();
    });

    it('renders actions wrapper when action is set', async () => {
      const page = await create('<awc-snackbar message="Hello" action="OK"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__actions')).toBeTruthy();
    });

    it('does not render actions wrapper when no action', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__actions')).toBeNull();
    });

    it('renders close wrapper when closeable', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__close')).toBeTruthy();
    });

    it('renders both action and close in stacked mode', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" action="Undo this" closeable stacked></awc-snackbar>'
      );
      const shadow = page.root?.shadowRoot;
      expect(shadow?.querySelector('.md-snackbar__action-btn')).toBeTruthy();
      expect(shadow?.querySelector('.md-snackbar__close awc-icon-button')).toBeTruthy();
    });
  });

  // ─── Props ────────────────────────────────────────────────

  describe('props', () => {
    it('reflects open attribute', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      expect(page.root?.hasAttribute('open')).toBe(true);
    });

    it('reflects closeable attribute', async () => {
      const page = await create('<awc-snackbar closeable message="Hello"></awc-snackbar>');
      expect(page.root?.hasAttribute('closeable')).toBe(true);
    });

    it('reflects position attribute', async () => {
      const page = await create('<awc-snackbar position="bottom-start" message="Hello"></awc-snackbar>');
      expect(page.root?.getAttribute('position')).toBe('bottom-start');
    });

    it('reflects stacked attribute', async () => {
      const page = await create('<awc-snackbar stacked message="Hello" action="OK"></awc-snackbar>');
      expect(page.root?.hasAttribute('stacked')).toBe(true);
    });

    it('defaults position to bottom', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--bottom');
    });

    it('defaults autoHide to true', async () => {
      const page = await create('<awc-snackbar></awc-snackbar>');
      expect(page.rootInstance.autoHide).toBe(true);
    });

    it('defaults autoHideDuration to 4000', async () => {
      const page = await create('<awc-snackbar></awc-snackbar>');
      expect(page.rootInstance.autoHideDuration).toBe(4000);
    });
  });

  // ─── Classes ──────────────────────────────────────────────

  describe('classes', () => {
    it('applies open class when open', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--open');
    });

    it('applies stacked class', async () => {
      const page = await create('<awc-snackbar stacked message="Hello" action="OK"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--stacked');
    });

    it('applies position class bottom-start', async () => {
      const page = await create('<awc-snackbar position="bottom-start" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--bottom-start');
    });

    it('applies position class bottom-end', async () => {
      const page = await create('<awc-snackbar position="bottom-end" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--bottom-end');
    });

    it('applies position class top', async () => {
      const page = await create('<awc-snackbar position="top" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--top');
    });

    it('applies position class top-start', async () => {
      const page = await create('<awc-snackbar position="top-start" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--top-start');
    });

    it('applies position class top-end', async () => {
      const page = await create('<awc-snackbar position="top-end" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--top-end');
    });

    it('applies position class start', async () => {
      const page = await create('<awc-snackbar position="start" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--start');
    });

    it('applies position class end', async () => {
      const page = await create('<awc-snackbar position="end" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--end');
    });

    it('applies position class center', async () => {
      const page = await create('<awc-snackbar position="center" message="Hello"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--center');
    });

    it('applies with-action class when action is set', async () => {
      const page = await create('<awc-snackbar message="Hello" action="OK"></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--with-action');
    });

    it('applies with-close class when closeable', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      expect(page.root).toHaveClass('md-snackbar--with-close');
    });
  });

  // ─── Accessibility ────────────────────────────────────────

  describe('accessibility', () => {
    it('has role="status"', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__announcement')?.getAttribute('role')).toBe('status');
    });

    it('has aria-live="polite"', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__announcement')?.getAttribute('aria-live')).toBe('polite');
    });

    it('has aria-atomic="true"', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('.md-snackbar__announcement')?.getAttribute('aria-atomic')).toBe('true');
    });

    it('updates the persistent live region only for the open cycle', async () => {
      const page = await create('<awc-snackbar message="Saved"></awc-snackbar>');
      const region = page.root?.shadowRoot?.querySelector('[role="status"]');
      expect(region?.textContent).toBe('');
      await page.rootInstance.show();
      await page.waitForChanges();
      expect(region?.textContent).toBe('Saved');
      const exit = page.rootInstance.whenClosed();
      await page.rootInstance.hide();
      await page.waitForChanges();
      await exit;
      expect(region?.textContent).toBe('');
      expect(page.root?.shadowRoot?.querySelector('[role="status"]')).toBe(region);
    });

    it('close button has aria-label="Dismiss"', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      const close = page.root?.shadowRoot?.querySelector('.md-snackbar__close awc-icon-button');
      expect(close?.getAttribute('aria-label')).toBe('Dismiss');
    });

    it('action renders as an awc-button (text variant)', async () => {
      const page = await create('<awc-snackbar message="Hello" action="Undo"></awc-snackbar>');
      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn');
      // The action is a real awc-button, which supplies the accessible button
      // semantics, focus ring, ripple and keyboard activation (matching the
      // close button, which is an awc-icon-button).
      expect(btn?.tagName.toLowerCase()).toBe('awc-button');
    });

    it('dismisses on Escape key when closeable and open', async () => {
      const page = await create('<awc-snackbar open message="Hello" closeable></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await delay(200);
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(false);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ reason: 'close' });
    });

    it('does not dismiss on Escape when not closeable', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(true);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ─── Events — mdOpen ──────────────────────────────────────

  describe('events - mdOpen', () => {
    it('emits mdOpen when opened via show()', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdOpen', spy);
      await page.rootInstance.show();
      await page.waitForChanges();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('emits mdOpen when open prop set to true', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdOpen', spy);
      page.rootInstance.open = true;
      await page.waitForChanges();
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  // ─── Events — mdClose ─────────────────────────────────────

  describe('events - mdClose', () => {
    it('does not emit mdClose when action is clicked', async () => {
      const page = await create('<awc-snackbar open message="Hello" action="Undo"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn') as HTMLElement;
      btn?.click();
      await delay(200);
      await page.waitForChanges();

      expect(spy).not.toHaveBeenCalled();
      expect(page.rootInstance.open).toBe(true);
    });

    it('emits mdClose with reason "close" when close icon clicked', async () => {
      const page = await create('<awc-snackbar open message="Hello" closeable></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      const close = page.root?.shadowRoot?.querySelector('.md-snackbar__close awc-icon-button') as HTMLElement;
      close?.click();
      await delay(200);
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ reason: 'close' });
    });

    it('emits mdClose with reason "auto" on auto-hide timeout', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" auto-hide-duration="100"></awc-snackbar>'
      );
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      page.rootInstance.open = true;
      await page.waitForChanges();

      await new Promise(r => setTimeout(r, 150));
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ reason: 'auto' });
    });

    it('emits mdClose with reason "close" via hide() method', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      await page.rootInstance.hide();
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ reason: 'close' });
    });

    it('emits mdClose with custom reason via hide(reason)', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      await page.rootInstance.hide('action');
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].detail).toEqual({ reason: 'action' });
    });
  });

  // ─── Events — mdAction ────────────────────────────────────

  describe('events - mdAction', () => {
    it('emits mdAction when action button clicked', async () => {
      const page = await create('<awc-snackbar open message="Hello" action="Undo"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdAction', spy);

      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn') as HTMLElement;
      btn?.click();
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('does not dismiss the snackbar immediately on action click', async () => {
      const page = await create('<awc-snackbar open message="Hello" action="Undo"></awc-snackbar>');

      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn') as HTMLElement;
      btn?.click();
      await delay(50);
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(true);
    });

    it('starts auto-hide timer after action click', async () => {
      const page = await create(
        '<awc-snackbar open message="Hello" action="Retry" auto-hide-duration="100"></awc-snackbar>'
      );
      page.root?.setAttribute('auto-hide', 'false');
      await page.waitForChanges();

      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn') as HTMLElement;
      btn?.click();
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(true);

      await delay(150);
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(false);
    });
  });

  // ─── Auto-hide ────────────────────────────────────────────

  describe('auto-hide', () => {

    it('auto-dismisses after autoHideDuration', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" auto-hide-duration="100"></awc-snackbar>'
      );
      page.rootInstance.open = true;
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(true);

      await delay(150);
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(false);
    });

    it('does not auto-dismiss when autoHide is false', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" auto-hide="false" auto-hide-duration="50"></awc-snackbar>'
      );
      page.rootInstance.open = true;
      await page.waitForChanges();

      await delay(100);
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(true);
    });

    it('pauses auto-hide on mouseenter and resumes on mouseleave', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" auto-hide-duration="100"></awc-snackbar>'
      );
      page.rootInstance.open = true;
      await page.waitForChanges();

      const surface = page.root?.shadowRoot?.querySelector('.md-snackbar__surface') as HTMLElement;
      surface?.dispatchEvent(new Event('mouseenter'));
      await page.waitForChanges();

      await delay(150);
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(true);

      surface?.dispatchEvent(new Event('mouseleave'));
      await page.waitForChanges();

      await delay(150);
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(false);
    });

    it('clears timer on close', async () => {
      const page = await create(
        '<awc-snackbar message="Hello" auto-hide-duration="100"></awc-snackbar>'
      );
      page.rootInstance.open = true;
      await page.waitForChanges();

      page.rootInstance.open = false;
      await page.waitForChanges();

      const closeSpy = jest.fn();
      page.root?.addEventListener('mdClose', closeSpy);
      await delay(200);
      expect(closeSpy).not.toHaveBeenCalled();
    });
  });

  // ─── Methods ──────────────────────────────────────────────

  describe('methods', () => {
    it('show() opens the snackbar', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      await page.rootInstance.show();
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(true);
      expect(page.root).toHaveClass('md-snackbar--open');
    });

    it('hide() closes the snackbar', async () => {
      const page = await create('<awc-snackbar open message="Hello"></awc-snackbar>');
      await page.rootInstance.hide();
      await page.waitForChanges();
      expect(page.rootInstance.open).toBe(false);
    });

    it('hide() is a no-op when already closed', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);
      await page.rootInstance.hide();
      await page.waitForChanges();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ─── Keyboard ─────────────────────────────────────────────

  describe('keyboard', () => {
    it('action activation is delegated to the awc-button (its click → mdAction)', async () => {
      // Keyboard activation (Enter/Space) is now owned by the awc-button, which
      // translates it to a native click — covered by awc-button's own spec and
      // the snackbar story's play test in a real browser. Here we assert the
      // wiring that path drives: the action awc-button's click emits mdAction.
      const page = await create('<awc-snackbar open message="Hello" action="Undo"></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdAction', spy);

      const btn = page.root?.shadowRoot?.querySelector('.md-snackbar__action-btn') as HTMLElement;
      btn?.click();
      await page.waitForChanges();

      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('Escape dismisses when closeable', async () => {
      const page = await create('<awc-snackbar open message="Hello" closeable></awc-snackbar>');
      const spy = jest.fn();
      page.root?.addEventListener('mdClose', spy);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await delay(200);
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(false);
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('Escape does nothing when not closeable', async () => {
      const page = await create('<awc-snackbar open message="Hello" action="Undo"></awc-snackbar>');

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await page.waitForChanges();

      expect(page.rootInstance.open).toBe(true);
    });
  });

  // ─── Parts ────────────────────────────────────────────────

  describe('parts', () => {
    it('exposes surface part', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('[part="surface"]')).toBeTruthy();
    });

    it('exposes message part', async () => {
      const page = await create('<awc-snackbar message="Hello"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('[part="message"]')).toBeTruthy();
    });

    it('exposes actions part when action is present', async () => {
      const page = await create('<awc-snackbar message="Hello" action="OK"></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('[part="actions"]')).toBeTruthy();
    });

    it('exposes close part when closeable', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      expect(page.root?.shadowRoot?.querySelector('[part="close"]')).toBeTruthy();
    });
  });

  // ─── Slots ────────────────────────────────────────────────

  describe('slots', () => {
    it('renders default slot for supporting text', async () => {
      const page = await create('<awc-snackbar>Custom message</awc-snackbar>');
      const slot = page.root?.shadowRoot?.querySelector('.md-snackbar__message slot:not([name])');
      expect(slot).toBeTruthy();
    });

    it('renders action slot', async () => {
      const page = await create('<awc-snackbar message="Hello" action="Undo"></awc-snackbar>');
      const slot = page.root?.shadowRoot?.querySelector('slot[name="action"]');
      expect(slot).toBeTruthy();
    });

    it('renders close slot when closeable', async () => {
      const page = await create('<awc-snackbar message="Hello" closeable></awc-snackbar>');
      const slot = page.root?.shadowRoot?.querySelector('slot[name="close"]');
      expect(slot).toBeTruthy();
    });
  });

  // ─── RTL ──────────────────────────────────────────────────

  describe('RTL', () => {
    it('renders in RTL context', async () => {
      const page = await newSpecPage({
        components: [MdSnackbar],
        html: `<div dir="rtl"><awc-snackbar message="Hello" action="OK" closeable></awc-snackbar></div>`,
      });
      expect(page.root).toBeTruthy();
    });
  });

  // ─── Custom CSS API ───────────────────────────────────────

  describe('custom CSS API', () => {
    it('accepts CSS custom property overrides', async () => {
      const page = await create(
        '<awc-snackbar style="--md-snackbar-container-color: red;" message="Hello"></awc-snackbar>'
      );
      expect(page.root).toBeTruthy();
    });
  });
});


describe('awc-snackbar retained communication controls', () => {
  afterEach(() => { jest.useRealTimers(); });

  it('renders action-only and close-only slotted controls without placeholder props', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar><button slot="action">Retry</button><button slot="close">Dismiss</button></awc-snackbar>' });
    expect(page.root).toHaveClass('md-snackbar--with-action');
    expect(page.root).toHaveClass('md-snackbar--with-close');
    expect(page.root!.shadowRoot!.querySelector('slot[name="action"]')).not.toBeNull();
    expect(page.root!.shadowRoot!.querySelector('slot[name="close"]')).not.toBeNull();
  });

  it('cancels, enables and reschedules an open timer when its public configuration changes', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar open auto-hide="false"></awc-snackbar>' });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const root = page.root! as HTMLAwcSnackbarElement;
    const closed = jest.fn(); root.addEventListener('mdClose', closed);
    root.autoHideDuration = 100; root.autoHide = true; await page.waitForChanges();
    jest.advanceTimersByTime(60);
    root.autoHideDuration = 200; await page.waitForChanges();
    jest.advanceTimersByTime(150); expect(root.open).toBe(true);
    root.autoHide = false; await page.waitForChanges();
    jest.advanceTimersByTime(1000); expect(root.open).toBe(true);
    root.autoHide = true; await page.waitForChanges();
    jest.advanceTimersByTime(200); await page.waitForChanges();
    expect(root.open).toBe(false); expect(closed).toHaveBeenCalledTimes(1);
    expect(closed.mock.calls[0][0].detail).toEqual({ reason: 'auto' });
  });

  it('keeps focus and hover pauses independent, including action timers and duration edits', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar open auto-hide="false" action="Retry"></awc-snackbar>' });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const root = page.root! as HTMLAwcSnackbarElement;
    root.autoHideDuration = 100; await page.waitForChanges();
    const surface = root.shadowRoot!.querySelector('[part="surface"]')!;
    surface.dispatchEvent(new Event('mouseenter'));
    surface.dispatchEvent(new Event('focusin'));
    (root.shadowRoot!.querySelector('awc-button') as HTMLElement).click();
    root.autoHideDuration = 200; await page.waitForChanges();
    surface.dispatchEvent(new Event('mouseleave'));
    jest.advanceTimersByTime(1000); expect(root.open).toBe(true);
    surface.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
    jest.advanceTimersByTime(199); expect(root.open).toBe(true);
    jest.advanceTimersByTime(1); await page.waitForChanges(); expect(root.open).toBe(false);
  });

  it('enables auto-hide while hovered without dismissing before interaction ends', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar open auto-hide="false"></awc-snackbar>' });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }); const root = page.root! as HTMLAwcSnackbarElement;
    const surface = root.shadowRoot!.querySelector('[part="surface"]')!;
    surface.dispatchEvent(new Event('mouseenter'));
    root.autoHideDuration = 100; root.autoHide = true; await page.waitForChanges();
    jest.advanceTimersByTime(500); expect(root.open).toBe(true);
    surface.dispatchEvent(new Event('mouseleave'));
    jest.advanceTimersByTime(100); await page.waitForChanges(); expect(root.open).toBe(false);
  });
});


describe('awc-snackbar merged lifecycle', () => {
  afterEach(() => { jest.useRealTimers(); });

  it('updates the live announcement when the fallback message changes', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar open auto-hide="false" message="Before"></awc-snackbar>' });
    const root = page.root! as HTMLAwcSnackbarElement;
    const announcement = root.shadowRoot!.querySelector('[role="status"]')!;
    expect(announcement.textContent).toBe('Before');
    root.message = 'After';
    await page.waitForChanges();
    expect(announcement.textContent).toBe('After');
    await root.hide();
    await page.waitForChanges();
    expect(announcement.textContent).toBe('');
    root.remove();
  });

  it('keeps a pending close authoritative over timer configuration and hover changes', async () => {
    const page = await newSpecPage({ components: [MdSnackbar], html: '<awc-snackbar open auto-hide="false" closeable></awc-snackbar>' });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const root = page.root! as HTMLAwcSnackbarElement;
    const closed = jest.fn();
    root.addEventListener('mdClose', closed);
    const completion = root.whenClosed();
    (root.shadowRoot!.querySelector('awc-icon-button') as HTMLElement).click();
    root.autoHideDuration = 10;
    root.autoHide = true;
    const surface = root.shadowRoot!.querySelector('[part="surface"]')!;
    surface.dispatchEvent(new Event('mouseenter'));
    surface.dispatchEvent(new Event('mouseleave'));
    await page.waitForChanges();
    jest.advanceTimersByTime(149);
    expect(root.open).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await page.waitForChanges();
    await completion;
    expect(root.open).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(closed.mock.calls[0][0].detail).toEqual({ reason: 'close' });
    root.remove();
  });
});

describe('awc-snackbar countdown intent across reconnect', () => {
  afterEach(() => { jest.useRealTimers(); });

  async function create(autoHide = false) {
    const page = await newSpecPage({ components: [MdSnackbar], html: `<awc-snackbar open auto-hide="${autoHide}" action="Undo"></awc-snackbar>` });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const root = page.root! as HTMLAwcSnackbarElement;
    root.autoHideDuration = 100;
    await page.waitForChanges();
    const destination = page.doc.createElement('div');
    page.doc.body.appendChild(destination);
    const closed = jest.fn();
    root.addEventListener('mdClose', closed);
    const action = () => (root.shadowRoot!.querySelector('.md-snackbar__action-btn') as HTMLElement).click();
    return { page, root, destination, closed, action };
  }

  it('resumes an action-requested timer after a same-task move and preserves whenClosed cycles', async () => {
    const { page, root, destination, closed, action } = await create();
    const acted = jest.fn();
    root.addEventListener('mdAction', acted);
    let disconnected = false;
    const disconnectedCycle = root.whenClosed().then(() => { disconnected = true; });
    // Let Stencil's async method proxy subscribe to the original open cycle.
    await page.waitForChanges();
    action();
    root.remove();
    destination.appendChild(root);
    await page.waitForChanges();
    expect(disconnected).toBe(true);
    await disconnectedCycle;
    let completed = false;
    const reconnectedCycle = root.whenClosed().then(() => { completed = true; });
    await page.waitForChanges();
    jest.advanceTimersByTime(99);
    expect(root.open).toBe(true);
    expect(completed).toBe(false);
    jest.advanceTimersByTime(1);
    await page.waitForChanges();
    expect(root.open).toBe(false);
    await reconnectedCycle;
    expect(acted).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(closed.mock.calls[0][0].detail).toEqual({ reason: 'auto' });
    jest.advanceTimersByTime(500);
    expect(closed).toHaveBeenCalledTimes(1);
    root.remove();
  });

  it.each([false, true])('preserves autoHide=%s without an action during a retained move', async autoHide => {
    const { page, root, destination, closed } = await create(autoHide);
    root.remove();
    destination.appendChild(root);
    await page.waitForChanges();
    jest.advanceTimersByTime(100);
    await page.waitForChanges();
    expect(root.open).toBe(!autoHide);
    expect(closed).toHaveBeenCalledTimes(autoHide ? 1 : 0);
    root.remove();
  });

  it('uses the duration edited while detached without consuming the pending timer', async () => {
    const { page, root, destination, closed, action } = await create();
    action();
    root.remove();
    root.autoHideDuration = 200;
    await page.waitForChanges();
    jest.advanceTimersByTime(1000);
    expect(root.open).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    destination.appendChild(root);
    await page.waitForChanges();
    jest.advanceTimersByTime(199);
    expect(root.open).toBe(true);
    jest.advanceTimersByTime(1);
    await page.waitForChanges();
    expect(root.open).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
    root.remove();
  });

  it.each([false, true])('honors autoHide changed to %s while detached', async autoHide => {
    const { page, root, destination, closed } = await create(!autoHide);
    root.remove();
    root.autoHide = autoHide;
    await page.waitForChanges();
    jest.advanceTimersByTime(1000);
    expect(root.open).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    destination.appendChild(root);
    await page.waitForChanges();
    jest.advanceTimersByTime(100);
    await page.waitForChanges();
    expect(root.open).toBe(!autoHide);
    expect(closed).toHaveBeenCalledTimes(autoHide ? 1 : 0);
    root.remove();
  });

  it('keeps focus and hover pauses independent after reconnect', async () => {
    const { page, root, destination, closed, action } = await create();
    const surface = root.shadowRoot!.querySelector('[part="surface"]')!;
    surface.dispatchEvent(new Event('mouseenter'));
    surface.dispatchEvent(new Event('focusin'));
    action();
    root.remove();
    destination.appendChild(root);
    await page.waitForChanges();
    surface.dispatchEvent(new Event('mouseenter'));
    surface.dispatchEvent(new Event('focusin'));
    surface.dispatchEvent(new Event('mouseleave'));
    jest.advanceTimersByTime(500);
    expect(root.open).toBe(true);
    surface.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null }));
    jest.advanceTimersByTime(99);
    expect(root.open).toBe(true);
    jest.advanceTimersByTime(1);
    await page.waitForChanges();
    expect(root.open).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
    root.remove();
  });

  it('does not carry an action countdown into a closed and reopened cycle', async () => {
    const { page, root, destination, closed, action } = await create();
    action();
    root.remove();
    await root.hide();
    await page.waitForChanges();
    destination.appendChild(root);
    await page.waitForChanges();
    await root.show();
    await page.waitForChanges();
    jest.advanceTimersByTime(500);
    expect(root.open).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(closed.mock.calls[0][0].detail).toEqual({ reason: 'close' });
    root.remove();
  });
});
