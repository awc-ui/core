import { newE2EPage } from '@stencil/core/testing';

describe('awc-radio e2e', () => {
  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-radio value="option1"></awc-radio>');
    const el = await page.find('awc-radio');
    expect(el).not.toBeNull();
  });

  it('fires mdChange on click', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-radio value="option1"></awc-radio>');
    const el = await page.find('awc-radio');
    const spy = await el.spyOnEvent('mdChange');
    await el.click();
    await page.waitForChanges();
    expect(spy).toHaveReceivedEvent();
  });

  it('keeps explicit false soft-disabled colors stable through adoption and preserves selection motion', async () => {
    const page = await newE2EPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent(`
      <div style="--md-sys-color-primary: #2468ac; --md-sys-color-on-surface: #202020;
        --md-sys-color-on-surface-variant: #654321; --md-sys-motion-duration-medium4: 10s">
        <awc-radio id="enabled-on" checked></awc-radio>
        <awc-radio id="false-on" checked soft-disabled="false"></awc-radio>
        <awc-radio id="enabled-off"></awc-radio>
        <awc-radio id="false-off" soft-disabled="false"></awc-radio>
        <awc-radio id="soft" checked soft-disabled></awc-radio>
        <awc-radio id="hard" checked disabled></awc-radio>
      </div>
    `);
    await page.waitForFunction(() => [...document.querySelectorAll('awc-radio')].every(node =>
      node.hasAttribute('data-awc-motion-ready')));

    const result = await page.evaluate(async () => {
      const read = (id: string) => {
        const root = document.getElementById(id)!.shadowRoot!;
        return {
          border: getComputedStyle(root.querySelector('[part="outer-circle"]')!).borderTopColor,
          dot: getComputedStyle(root.querySelector('[part="inner-circle"]')!).backgroundColor,
          ripple: getComputedStyle(root.querySelector('.md-radio__ripple-layer')!).display,
          stateLayer: getComputedStyle(root.querySelector('[part="state-layer"]')!).display,
        };
      };
      const initial = Object.fromEntries(['enabled-on', 'false-on', 'enabled-off', 'false-off', 'soft', 'hard']
        .map(id => [id, read(id)]));
      const transitions: string[] = [];
      for (const id of ['false-on', 'false-off']) {
        const host = document.getElementById(id)!;
        host.shadowRoot!.addEventListener('transitionrun', event => transitions.push((event as TransitionEvent).propertyName));
        // A managed first snapshot omits false boolean attributes after Core upgrade.
        host.removeAttribute('soft-disabled');
      }
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return { initial, after: { on: read('false-on'), off: read('false-off') }, transitions };
    });
    expect(result.initial['false-on']).toEqual(result.initial['enabled-on']);
    expect(result.initial['false-off']).toEqual(result.initial['enabled-off']);
    expect(result.initial.soft).toEqual(result.initial.hard);
    expect(result.initial.soft.border).not.toEqual(result.initial['enabled-on'].border);
    expect(result.after.on).toEqual(result.initial['false-on']);
    expect(result.after.off).toEqual(result.initial['false-off']);
    expect(result.transitions).toEqual([]);

    await (await page.find('#false-off')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => {
      const host = document.getElementById('false-off') as HTMLAwcRadioElement;
      const dot = host.shadowRoot!.querySelector('[part="inner-circle"]')!;
      return { checked: host.checked, animating: dot.getAnimations().some(animation =>
        (animation as CSSTransition).transitionProperty === 'transform' && animation.playState === 'running') };
    })).toEqual({ checked: true, animating: true });
  });
});
