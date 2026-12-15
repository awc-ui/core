import { newE2EPage } from '@stencil/core/testing';

describe('awc-icon-button e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-icon-button icon="favorite"></awc-icon-button>');
    const el = await page.find('awc-icon-button');
    expect(el).not.toBeNull();
  });

  it('fires mdClick', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-icon-button icon="favorite"></awc-icon-button>');
    const el = await page.find('awc-icon-button');
    const spy = await el.spyOnEvent('mdClick');
    await el.click();
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('honors a listener attached before Core starts without replaying an early click', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-icon-button toggle icon="favorite"></awc-icon-button>
      <script>
        const button = document.querySelector('awc-icon-button');
        button.dataset.definedBeforeClick = String(!!customElements.get('awc-icon-button'));
        button.dataset.activations = '0';
        button.addEventListener('awc-icon-button-activate', (event) => {
          button.dataset.activations = String(Number(button.dataset.activations) + 1);
          event.preventDefault();
        });
        button.click();
      </script>
    `);

    const button = await page.find('awc-icon-button');
    expect(button.getAttribute('data-defined-before-click')).toBe('false');
    expect(button.getAttribute('data-activations')).toBe('0');
    expect(await button.getProperty('selected')).toBe(false);
    await button.click();
    await page.waitForChanges();
    expect(button.getAttribute('data-activations')).toBe('1');
    expect(await button.getProperty('selected')).toBe(false);
  });

  it('opens a sanitized standalone link before toggling and emitting mdClick', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<awc-icon-button toggle href=" /settings " target="_blank" icon="favorite"></awc-icon-button>',
    );

    const calls = await page.evaluate(() => {
      const button = document.querySelector('awc-icon-button')!;
      const calls: unknown[] = [];
      window.open = (href, target, features) => {
        calls.push(['open', href, target, features, button.selected]);
        return null;
      };
      button.addEventListener('awc-icon-button-activate', (event) => {
        calls.push(['activate', (event as CustomEvent).detail.href, button.selected]);
      });
      button.addEventListener('mdClick', (event) => {
        calls.push(['mdClick', event.detail, button.selected]);
        event.preventDefault();
      });

      button.click();
      button.href = 'javascript:void(0)';
      button.click();
      button.href = '';
      button.click();
      return calls;
    });

    expect(calls).toEqual([
      ['activate', '/settings', false],
      ['open', '/settings', '_blank', 'noopener,noreferrer', false],
      ['mdClick', { selected: true }, true],
      ['activate', '', true],
      ['mdClick', { selected: false }, false],
      ['activate', '', false],
      ['mdClick', { selected: true }, true],
    ]);
  });

  it('vetoes navigation, selection, and mdClick even with an override registered', async () => {
    const page = await newE2EPage();
    await page.setContent(
      '<div><awc-icon-button toggle href="/settings" icon="favorite"></awc-icon-button></div>',
    );

    const result = await page.evaluate(() => {
      const button = document.querySelector('awc-icon-button')!;
      const originalEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      const calls: unknown[] = [];
      window.open = () => {
        calls.push('open');
        return null;
      };
      button.parentElement!.addEventListener('awc-icon-button-activate', () => calls.push('parent'));
      button.addEventListener('mdClick', () => calls.push('mdClick'));
      button.addEventListener('awc-icon-button-activate', (event) => {
        const { detail } = event as CustomEvent;
        calls.push([
          event.target === button,
          event.bubbles,
          event.cancelable,
          detail.originalEvent === originalEvent,
          detail.href,
          detail.target,
        ]);
        detail.onActivated(() => calls.push('override'), true);
        event.preventDefault();
      });

      button.dispatchEvent(originalEvent);
      return { calls, selected: button.selected };
    });

    expect(result).toEqual({
      calls: [[true, false, true, true, '/settings', '_self']],
      selected: false,
    });
  });

  it('reports the admitted toggle before mdClick and expires the registration after dispatch', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-icon-button toggle href="/settings" icon="favorite"></awc-icon-button>');

    const calls = await page.evaluate(async () => {
      const button = document.querySelector('awc-icon-button')!;
      const calls: unknown[] = [];
      let attemptLateOverride = () => {};
      window.open = () => {
        calls.push(['open', button.selected]);
        return null;
      };
      button.addEventListener('mdClick', (event) => {
        calls.push(['mdClick', event.detail, button.selected]);
        attemptLateOverride();
      });
      button.addEventListener('awc-icon-button-activate', (event) => {
        const { detail } = event as CustomEvent;
        calls.push(['activate', detail.originalEvent instanceof MouseEvent, button.selected]);
        detail.onActivated((selected: boolean) => {
          calls.push(['route', selected, button.selected]);
        }, true);
        attemptLateOverride = () => detail.onActivated(() => calls.push('late override'), true);
      }, { once: true });

      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      attemptLateOverride();

      const parent = button.parentElement!;
      button.remove();
      parent.append(button);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      button.addEventListener('awc-icon-button-activate', () => attemptLateOverride(), { once: true });
      button.click();
      return calls;
    });

    expect(calls).toEqual([
      ['activate', true, false],
      ['route', true, true],
      ['mdClick', { selected: true }, true],
      ['open', true],
      ['mdClick', { selected: false }, false],
    ]);
  });
});
