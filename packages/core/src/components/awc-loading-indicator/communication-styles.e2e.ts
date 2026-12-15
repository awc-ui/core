import { newE2EPage } from '@stencil/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Hook = { name: string; value: string; selector?: string; property: string; expected: string; attrs?: string; pseudo?: string; light?: boolean; time?: number };
const color = '#123456'; const rgb = 'rgb(18, 52, 86)';
const hook = (name: string, value: string, property: string, expected = value, selector?: string, extra: Partial<Hook> = {}): Hook => ({ name, value, property, expected, selector, ...extra });
const paint = (name: string, property: string, selector?: string, extra: Partial<Hook> = {}) => hook(name, color, property, rgb, selector, extra);
const contracts: { tag: string; attrs?: string; content?: string; hooks: Hook[] }[] = [
  { tag: 'awc-badge', attrs: 'value="8" icon="star"', hooks: [
    paint('container-color', 'backgroundColor'), paint('label-color', 'color', '[part="label"]'), hook('container-shape', '7px', 'borderTopLeftRadius'),
    paint('icon-color', 'color', '[part="icon"]'), hook('icon-size', '17px', 'fontSize', '17px', '[part="icon"]'),
    hook('offset-x', '11px', 'transform', 'matrix(1, 0, 0, 1, 11, 0)'), hook('offset-y', '13px', 'transform', 'matrix(1, 0, 0, 1, 0, 13)'),
    hook('large-height', '26px', 'height'), hook('large-padding', '3px 9px', 'padding', '3px 9px'), hook('small-size', '13px', 'width', '13px', undefined, { attrs: 'variant="small"' }),
  ] },
  { tag: 'awc-loading-indicator', attrs: 'variant="contained"', hooks: [
    paint('color', 'backgroundColor', '[part="shape"]'), hook('size', '64px', 'width'), hook('shape-size', '27px', 'width', '27px', '[part="shape"]'),
    paint('container-color', 'backgroundColor'), hook('container-shape', '9px', 'borderTopLeftRadius'),
  ] },
  { tag: 'awc-meter', attrs: 'value="50" show-label label="Storage" show-value', hooks: [
    paint('indicator-color', 'backgroundColor', '[part="indicator"]'), paint('track-color', 'backgroundColor', '[part="track"]'),
    hook('track-shape', '9px', 'borderTopLeftRadius', '9px', '[part="track"]'), hook('height', '11px', 'height', '11px', '[part="track"]'),
    paint('label-color', 'color', '[part="label"]'), paint('value-color', 'color', '[part="value"]'),
    hook('size', '76px', 'width', '76px', '[part="circular"]', { attrs: 'variant="circular" value="50"' }),
  ] },
  { tag: 'awc-progress-indicator', attrs: 'value="40" thickness="12"', hooks: [
    paint('active-indicator-color', 'backgroundColor', '[part="active-indicator"]'), hook('active-indicator-shape', '3px', 'borderTopLeftRadius', '3px', '[part="active-indicator"]'),
    paint('track-color', 'backgroundColor', '[part="track"]'), hook('track-shape', '3px', 'borderTopLeftRadius', '3px', '[part="track"]'),
    paint('stop-indicator-color', 'backgroundColor', '[part="stop-indicator"]'), hook('stop-indicator-shape', '2px', 'borderTopLeftRadius', '2px', '[part="stop-indicator"]'),
    hook('stop-indicator-size', '7px', 'width', '7px', '[part="stop-indicator"]'), hook('stop-indicator-trailing-space', '9px', 'right', '9px', '[part="stop-indicator"]'),
    hook('track-active-indicator-space', '13px', '--geometry-gap', '13'),
    ...[1, 2, 3, 4].map((n) => paint(`four-color-${n}`, 'stroke', '.md-progress-indicator__circular-active', { attrs: 'variant="circular" indeterminate four-color', time: [0, 0.3, 0.55, 0.8][n - 1] * 5332 })),
  ] },
  { tag: 'awc-skeleton', attrs: 'variant="rectangular" animation="none"', hooks: [
    paint('color', 'backgroundColor', '[part="shape"]'), hook('highlight', color, 'backgroundImage', rgb, '[part="shape"]', { attrs: 'variant="rectangular" animation="wave"', pseudo: '::after' }),
    hook('radius', '9px', 'borderTopLeftRadius', '9px', '[part="shape"]'), hook('rounded-radius', '13px', 'borderTopLeftRadius', '13px', '[part="shape"]', { attrs: 'variant="rounded" animation="none"' }),
    hook('width', '123px', 'width'), hook('height', '37px', 'height', '37px', '[part="shape"]'),
    hook('size', '57px', 'width', '57px', '[part="shape"]', { attrs: 'variant="circular" animation="none"' }),
    hook('line-gap', '13px', 'rowGap', '13px', undefined, { attrs: 'lines="3" animation="none"' }),
    hook('pulse-duration', '7s', 'animationDuration', '7s', '[part="shape"]', { attrs: 'variant="rectangular" animation="pulse"' }),
    hook('wave-duration', '7s', 'animationDuration', '7s', '[part="shape"]', { attrs: 'variant="rectangular" animation="wave"', pseudo: '::after' }),
    hook('bloom-duration', '7s', 'animationDuration', '7s', undefined, { attrs: 'variant="rectangular" animation="pulse"' }),
  ] },
  { tag: 'awc-snackbar', attrs: 'open auto-hide="false" message="Saved"', content: '<button slot="action">Undo</button><button slot="close">Dismiss</button>', hooks: [
    paint('container-color', 'backgroundColor', '[part="surface"]'), paint('message-color', 'color', '[part="message"]'),
    paint('action-color', 'color', '[slot="action"]', { light: true }), paint('close-color', 'color', '[slot="close"]', { light: true }),
    hook('container-shape', '13px', 'borderTopLeftRadius', '13px', '[part="surface"]'), hook('min-width', '321px', 'minWidth', '321px', '[part="surface"]'), hook('max-width', '451px', 'maxWidth', '451px', '[part="surface"]'),
  ] },
  { tag: 'awc-status-dot', attrs: 'live state="online"', hooks: [
    hook('size', '21px', 'width'), paint('color', 'backgroundColor'), hook('pulse-color', color, 'boxShadow', rgb, undefined, { time: 0 }),
    paint('outline-color', 'outlineColor'), hook('outline-width', '5px', 'outlineWidth'), hook('inset-end', '11px', 'right'), hook('inset-block-end', '13px', 'bottom'), hook('pulse-duration', '7s', 'animationDuration'),
  ] },
  { tag: 'awc-tooltip', attrs: 'text="Tip" subhead="Title"', content: '<button>Trigger</button><button slot="actions">Action</button>', hooks: [
    paint('plain-container-color', 'backgroundColor', '[part="popup"]'), paint('plain-text-color', 'color', '[part="text"]'),
    paint('rich-container-color', 'backgroundColor', '[part="popup"]', { attrs: 'variant="rich" text="Tip" subhead="Title"' }),
    paint('rich-subhead-color', 'color', '[part="subhead"]', { attrs: 'variant="rich" text="Tip" subhead="Title"' }),
    paint('rich-text-color', 'color', '[part="supporting-text"]', { attrs: 'variant="rich" text="Tip"' }),
    paint('rich-action-color', 'color', '[slot="actions"]', { attrs: 'variant="rich" text="Tip"', light: true }),
    hook('container-shape', '9px', 'borderTopLeftRadius', '9px', '[part="popup"]'), hook('plain-max-inline-size', '251px', 'maxWidth', '251px', '[part="popup"]'),
    hook('rich-container-shape', '17px', 'borderTopLeftRadius', '17px', '[part="popup"]', { attrs: 'variant="rich"' }),
    hook('rich-min-inline-size', '151px', 'minWidth', '151px', '[part="popup"]', { attrs: 'variant="rich"' }),
    hook('rich-max-inline-size', '351px', 'maxWidth', '351px', '[part="popup"]', { attrs: 'variant="rich"' }),
  ] },
];

it('the browser style matrix covers exactly the published Communication CSS contract', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '../../../custom-elements.json'), 'utf8'));
  for (const contract of contracts) {
    const component = manifest.modules.flatMap((module: any) => module.declarations || []).find((declaration: any) => declaration.tagName === contract.tag);
    expect(contract.hooks.map(item => `--md-${contract.tag.slice(4)}-${item.name}`).sort()).toEqual(component.cssProperties.map((property: any) => property.name).sort());
  }
});

for (const contract of contracts) {
  it(`${contract.tag} consumes every declared CSS hook in its rendered styles`, async () => {
    const page = await newE2EPage();
    try {
      await page.setViewport({ width: 1200, height: 900 });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.setContent(contract.hooks.map((item, index) => `<div style="position:relative;width:400px;height:100px"><${contract.tag} id="hook-${index}" ${item.attrs ?? contract.attrs ?? ''} style="--md-badge-offset-x:0px;--md-badge-offset-y:0px;--md-${contract.tag.slice(4)}-${item.name}:${item.value};">${contract.content ?? ''}</${contract.tag}></div>`).join(''));
      await page.waitForChanges();
      await page.evaluate(() => { for (const host of document.querySelectorAll('[id^=hook-]')) for (const animation of host.getAnimations({ subtree: true })) if (animation.effect?.getTiming().iterations !== Infinity) animation.finish(); });
      const actual = await page.evaluate((hooks: Hook[]) => hooks.map((item, index) => {
        const host = document.getElementById(`hook-${index}`)!;
        const node = item.selector ? (item.light ? host : host.shadowRoot!).querySelector(item.selector)! : host;
        if (item.time !== undefined) for (const animation of node.getAnimations()) {
          if ((animation as CSSAnimation).animationName === 'md-four-color' || (animation as CSSAnimation).animationName === 'md-status-dot-pulse') { animation.pause(); animation.currentTime = item.time; }
        }
        if (item.property === '--geometry-gap') {
          const active = host.shadowRoot!.querySelector('[part="active-indicator"]')!.getBoundingClientRect();
          const track = host.shadowRoot!.querySelector('[part="track"]')!.getBoundingClientRect();
          return String(Math.round(track.left - active.right));
        }
        return (getComputedStyle(node, item.pseudo) as any)[item.property] as string;
      }), contract.hooks);
      contract.hooks.forEach((item, index) => {
        const label = `${contract.tag} --md-${contract.tag.slice(4)}-${item.name}`;
        if (item.property === 'backgroundImage' || item.property === 'boxShadow') expect({ label, consumed: actual[index].includes(item.expected) }).toEqual({ label, consumed: true });
        else expect({ label, value: actual[index] }).toEqual({ label, value: item.expected });
      });
    } finally { await page.close(); }
  });
}
