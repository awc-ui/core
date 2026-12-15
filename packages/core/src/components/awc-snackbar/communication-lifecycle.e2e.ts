import { newE2EPage } from '@stencil/core/testing';

it('snackbar detects initial, inserted and reassigned custom controls without placeholder props', async () => {
  const page = await newE2EPage();
  try {
    await page.setContent('<awc-snackbar open auto-hide="false"><button id="control" slot="action">Retry</button></awc-snackbar>');
    const slots = () => page.evaluate(() => [...document.querySelector('awc-snackbar')!.shadowRoot!.querySelectorAll('slot')].map(slot => slot.name));
    await page.waitForChanges(); expect(await slots()).toContain('action');
    await page.evaluate(() => document.getElementById('control')!.setAttribute('slot', 'close'));
    await page.waitForFunction(() => document.querySelector('awc-snackbar')!.shadowRoot!.querySelector('slot[name="close"]'));
    expect(await slots()).not.toContain('action');
    await page.evaluate(() => document.getElementById('control')!.remove());
    await page.waitForFunction(() => !document.querySelector('awc-snackbar')!.shadowRoot!.querySelector('slot[name="close"]'));
    await page.evaluate(() => { const button = document.createElement('button'); button.slot = 'action'; button.textContent = 'Undo'; document.querySelector('awc-snackbar')!.append(button); });
    await page.waitForFunction(() => document.querySelector('awc-snackbar')!.shadowRoot!.querySelector('slot[name="action"]'));
  } finally { await page.close(); }
});

it('tooltip keeps focus and hover ownership independent and detaches removed triggers', async () => {
  const page = await newE2EPage();
  try {
    await page.setContent('<awc-tooltip text="Tip" show-delay="0" hide-delay="10"><button id="trigger">Trigger</button></awc-tooltip><button id="outside">Outside</button>');
    await page.waitForChanges();
    await page.evaluate(() => {
      const button = document.getElementById('trigger')!;
      button.focus(); button.dispatchEvent(new MouseEvent('mouseenter')); button.dispatchEvent(new MouseEvent('mouseleave'));
    });
    await page.waitForFunction(() => (document.querySelector('awc-tooltip') as any).open);
    await new Promise(resolve => setTimeout(resolve, 40));
    expect(await page.evaluate(() => (document.querySelector('awc-tooltip') as any).open)).toBe(true);
    await page.evaluate(() => {
      document.getElementById('trigger')!.dispatchEvent(new MouseEvent('mouseenter'));
      document.getElementById('outside')!.focus();
    });
    await new Promise(resolve => setTimeout(resolve, 40));
    expect(await page.evaluate(() => (document.querySelector('awc-tooltip') as any).open)).toBe(true);
    await page.evaluate(() => document.getElementById('trigger')!.dispatchEvent(new MouseEvent('mouseleave')));
    await page.waitForFunction(() => !(document.querySelector('awc-tooltip') as any).open);
    await page.evaluate(async () => { await (document.querySelector('awc-tooltip') as any).show(); (window as any).oldTrigger = document.getElementById('trigger'); (window as any).oldTrigger.remove(); });
    await page.waitForFunction(() => !(document.querySelector('awc-tooltip') as any).open);
    expect(await page.evaluate(() => (window as any).oldTrigger.hasAttribute('aria-description'))).toBe(false);
    await page.evaluate(() => (window as any).oldTrigger.dispatchEvent(new MouseEvent('mouseenter')));
    await new Promise(resolve => setTimeout(resolve, 40));
    expect(await page.evaluate(() => (document.querySelector('awc-tooltip') as any).open)).toBe(false);
  } finally { await page.close(); }
});

it('reparented skeleton and progress retain reduced-motion subscriptions and progress animation', async () => {
  const page = await newE2EPage();
  try {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent('<div id="first"><awc-skeleton animation="wave"></awc-skeleton><awc-progress-indicator variant="circular" wave indeterminate></awc-progress-indicator></div><div id="second"></div>');
    await page.waitForChanges();
    await page.evaluate(() => { const target = document.getElementById('second')!; target.append(document.querySelector('awc-skeleton')!, document.querySelector('awc-progress-indicator')!); });
    await page.waitForChanges();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.waitForFunction(() => document.querySelector('awc-skeleton')!.classList.contains('md-skeleton--anim-none'));
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.waitForFunction(() => document.querySelector('awc-skeleton')!.classList.contains('md-skeleton--anim-wave'));
    const paths = () => page.evaluate(() => [...document.querySelector('awc-progress-indicator')!.shadowRoot!.querySelectorAll('path')].map(path => path.getAttribute('d')).join(''));
    const before = await paths(); await new Promise(resolve => setTimeout(resolve, 80));
    expect(await paths()).not.toBe(before);
  } finally { await page.close(); }
});


it('progress updates retained wave speed and density dimensions, including density reset', async () => {
  const page = await newE2EPage();
  try {
    await page.setContent('<awc-progress-indicator id="wave" wave indeterminate wave-length="40" wave-speed="40" wave-amplitude="4" style="width:400px"></awc-progress-indicator><awc-progress-indicator id="ring" variant="circular"></awc-progress-indicator><awc-progress-indicator id="initial-ring" variant="circular" density="-4"></awc-progress-indicator>');
    await page.waitForChanges();
    const dimensions = () => page.evaluate(() => {
      const wave = document.getElementById('wave')!; const ring = document.getElementById('ring')!;
      return { duration: wave.style.getPropertyValue('--_wave-duration'), height: getComputedStyle(wave).height, ring: getComputedStyle(ring).width, viewBox: ring.shadowRoot!.querySelector('svg')!.getAttribute('viewBox'), strokeWidth: ring.shadowRoot!.querySelector('[part="active-indicator"]')!.getAttribute('stroke-width') };
    });
    expect(await page.evaluate(() => {
      const ring = document.getElementById('initial-ring')!;
      return { width: getComputedStyle(ring).width, viewBox: ring.shadowRoot!.querySelector('svg')!.getAttribute('viewBox'), strokeWidth: ring.shadowRoot!.querySelector('[part="active-indicator"]')!.getAttribute('stroke-width') };
    })).toEqual({ width: '28px', viewBox: '0 0 28 28', strokeWidth: '2' });
    expect(await dimensions()).toEqual({ duration: '1000ms', height: '12px', ring: '40px', viewBox: '0 0 40 40', strokeWidth: '4' });
    await page.evaluate(() => { (document.getElementById('wave') as any).waveSpeed = 80; for (const element of document.querySelectorAll('awc-progress-indicator')) (element as any).density = -4; });
    await page.waitForChanges();
    expect(await dimensions()).toEqual({ duration: '500ms', height: '10px', ring: '28px', viewBox: '0 0 28 28', strokeWidth: '2' });
    await page.evaluate(() => { for (const element of document.querySelectorAll('awc-progress-indicator')) (element as any).density = 0; });
    await page.waitForChanges();
    expect(await dimensions()).toEqual({ duration: '500ms', height: '12px', ring: '40px', viewBox: '0 0 40 40', strokeWidth: '4' });
    await page.evaluate(() => {
      document.body.style.setProperty('--md-sys-density-scale', '-2');
      (document.getElementById('ring') as any).density = -4;
    });
    await page.waitForChanges();
    await page.evaluate(() => { (document.getElementById('ring') as any).density = undefined; });
    await page.waitForChanges();
    expect(await page.evaluate(() => {
      const ring = document.getElementById('ring')!;
      return { density: ring.getAttribute('density'), width: getComputedStyle(ring).width, viewBox: ring.shadowRoot!.querySelector('svg')!.getAttribute('viewBox'), strokeWidth: ring.shadowRoot!.querySelector('[part="active-indicator"]')!.getAttribute('stroke-width') };
    })).toEqual({ density: null, width: '34px', viewBox: '0 0 34 34', strokeWidth: '3' });
  } finally { await page.close(); }
});
