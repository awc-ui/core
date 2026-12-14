const cases = [...document.querySelectorAll('[data-case]')];
const hosts = cases.map(row => row.querySelector('awc-checkbox'));
const state = window.run = { samples: [], effects: [], shifts: [], violations: [], changes: 0 };
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const pending = 'data-awc-browser-pending';
const stages = { eligible: false, motion: null };

if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
  const shifts = new PerformanceObserver(list => {
    state.shifts.push(...list.getEntries().filter(entry => !entry.hadRecentInput).map(entry => entry.value));
  });
  shifts.observe({ type: 'layout-shift', buffered: true });
}
document.addEventListener('securitypolicyviolation', event => state.violations.push(event.effectiveDirective));
document.addEventListener('mdChange', () => state.changes++);

function rect(element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x, y, width, height];
}

function visible(element) {
  const style = getComputedStyle(element);
  return style.visibility === 'visible' && style.display !== 'none' && !!element.getClientRects().length;
}

function sample() {
  const rows = cases.map((row, index) => {
    const host = hosts[index];
    const label = row.querySelector('label');
    const mark = host.querySelector('[data-awc-placeholder-mark]');
    const target = mark || host.shadowRoot.querySelector('[part="target"]');
    const support = host.querySelector('[data-awc-placeholder-support]') ||
      host.shadowRoot?.querySelector('[part="supporting-text"]');
    const stateName = mark?.dataset.awcPlaceholderMark ??
      (host.indeterminate ? 'mixed' : host.checked ? 'checked' : 'unchecked');
    return {
      rect: rect(host), target: rect(target), label: rect(label), labelText: label.textContent,
      support: support ? rect(support) : null, supportText: support?.textContent ?? '',
      shown: visible(host) && visible(target) && visible(label) && (!support || visible(support)),
      stateName,
    };
  });
  state.samples.push({ rows, after: rect(document.querySelector('[data-after]')) });
  for (const host of hosts) {
    state.effects.push(...host.getAnimations({ subtree: true }).map(animation => animation.constructor.name));
  }
  if (!state.finished) requestAnimationFrame(sample);
}
requestAnimationFrame(sample);

async function reveal() {
  if (!stages.eligible || !stages.motion) return;
  for (const [index, host] of hosts.entries()) {
    const expected = cases[index].dataset.state;
    for (const event of ['transitionrun', 'animationstart']) {
      host.shadowRoot.addEventListener(event, motion => state.effects.push(motion.animationName ?? motion.propertyName));
    }
    const support = host.querySelector('[data-awc-placeholder-support]');
    if (!stages.motion.applyWithoutInteractionMotion(host, () => {
      host.checked = expected === 'checked';
      host.indeterminate = expected === 'mixed';
      host.supportingText = support?.textContent ?? '';
    })) throw new Error('Checkbox is not ready for its first snapshot');
  }
  await frame(); await frame(); await frame();
  for (const [index, host] of hosts.entries()) {
    const expected = cases[index].dataset.state;
    const rendered = host.classList.contains('md-checkbox--indeterminate') ? 'mixed' :
      host.classList.contains('md-checkbox--checked') ? 'checked' : 'unchecked';
    if (rendered !== expected) throw new Error('Snapshot did not render before handoff');
    host.querySelector('[data-awc-browser-placeholder]').remove();
    host.removeAttribute(pending);
  }
  await frame(); await frame(); await frame();
  state.finished = true;
  state.sameHosts = hosts.every((host, index) => host === cases[index].querySelector('awc-checkbox'));
}

state.attach = async () => {
  stages.eligible = true;
  await reveal();
};
state.upgrade = async () => {
  await import('/dist/components/awc-checkbox.js');
  while (hosts.some(host => !host.classList.contains('hydrated') || !host.hasAttribute('data-awc-motion-ready'))) await frame();
  stages.motion = await import('/interaction-motion.mjs');
  state.upgraded = true;
  await reveal();
};
