const hosts = [...document.querySelectorAll('awc-select, awc-button')];
const buttons = hosts.filter(host => host.localName === 'awc-button');
const pending = 'data-awc-browser-pending';
const prepared = 'data-awc-button-prepared';
const placeholderSlot = 'slot[name="awc-browser-placeholder"]';
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const run = window.run = {
  frames: [], clicks: 0, shifts: [], effects: [], violations: [], errors: [],
};
let eligible = false;
let motion;

if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
  const shifts = new PerformanceObserver(list => {
    run.shifts.push(...list.getEntries().filter(entry => !entry.hadRecentInput).map(entry => entry.value));
  });
  shifts.observe({ type: 'layout-shift', buffered: true });
}
document.addEventListener('securitypolicyviolation', event => run.violations.push(event.effectiveDirective));
document.addEventListener('mdClick', () => run.clicks++);

const readoutFor = host => host.querySelector('[data-awc-browser-placeholder]');
const fieldFor = host => host.shadowRoot.querySelector('awc-text-field').shadowRoot;
const text = element => element?.textContent.trim() ?? '';

function describe(host) {
  const readout = readoutFor(host);
  const select = host.localName === 'awc-select';
  const field = !readout && select ? fieldFor(host) : null;
  const label = readout
    ? select ? readout.querySelector('[data-awc-placeholder-label]') : readout
    : select ? field.querySelector('[part="label"]') : host.shadowRoot.querySelector('[part="label"]');
  const value = readout ? text(readout.querySelector('[data-awc-placeholder-value]')) : field?.querySelector('input').value ?? '';
  const support = text(readout?.querySelector('[data-awc-placeholder-support]') ?? field?.querySelector('[part="supporting-text"]'));
  const content = label?.querySelector('slot');
  const labelText = content ? content.assignedNodes().map(text).join('') : text(label);
  return {
    box: rect(host),
    visible: [host, label].every(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible'),
    label: labelText, value, support,
  };
}

function rect(element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x, y, width, height];
}

function sample() {
  run.frames.push({
    rows: hosts.map(describe),
    after: rect(document.querySelector('#details')),
  });
  for (const host of hosts) {
    for (const animation of host.getAnimations({ subtree: true })) {
      run.effects.push([host.localName, animation.transitionProperty ?? animation.animationName, animation.effect?.target?.localName]);
    }
  }
  if (!run.finished) requestAnimationFrame(sample);
}
requestAnimationFrame(sample);

async function handoff() {
  if (!eligible || !motion) return;
  for (const host of hosts) {
    const readout = readoutFor(host);
    for (const event of ['transitionrun', 'animationstart']) {
      host.shadowRoot.addEventListener(event, effect => {
        if (!effect.animationName?.startsWith('md-tf-autofill-')) {
          run.effects.push(effect.animationName ?? effect.propertyName);
        }
      });
    }
    if (!motion(host, () => {
      if (host.localName === 'awc-select') {
        host.label = text(readout.querySelector('[data-awc-placeholder-label]'));
        host.supportingText = text(readout.querySelector('[data-awc-placeholder-support]'));
        host.value = host.dataset.value ?? '';
      } else {
        if (![...host.childNodes].some(node => node !== readout &&
            (node.nodeType === Node.TEXT_NODE && text(node) || node.nodeType === Node.ELEMENT_NODE && !node.slot))) {
          host.append(text(readout));
        }
        host.setAttribute(prepared, '');
      }
    })) throw new Error(host.localName + ' was not ready for its first snapshot');
  }
  await frame(); await frame(); await frame();
  run.preparedButtons = buttons.map(host => {
    const root = host.shadowRoot;
    const readout = readoutFor(host);
    const liveChildren = [...root.children].filter(child => !child.matches('style, ' + placeholderSlot));
    return {
      pending: host.hasAttribute(pending),
      prepared: host.hasAttribute(prepared),
      label: !!root.querySelector('[part="label"]'),
      ripple: !!root.querySelector('awc-ripple'),
      anchor: !!root.querySelector('[part="anchor"]'),
      liveHidden: liveChildren.length > 0 && liveChildren.every(child => getComputedStyle(child).display === 'none'),
      readoutVisible: readout.getClientRects().length > 0 && getComputedStyle(readout).visibility === 'visible',
    };
  });
  for (const host of hosts) {
    if (host.localName === 'awc-select' &&
        fieldFor(host).querySelector('input').value !== text(readoutFor(host).querySelector('[data-awc-placeholder-value]'))) {
      throw new Error('Select displayed a different value before release');
    }
    readoutFor(host).remove();
    host.removeAttribute(pending);
    if (host.localName === 'awc-button') host.removeAttribute(prepared);
  }
  await frame(); await frame(); await frame();
  run.sameHosts = hosts.every((host, index) => host === document.querySelectorAll('awc-select, awc-button')[index]);
  run.finished = true;
}

run.attach = async () => {
  eligible = true;
  await handoff();
};
run.upgrade = async () => {
  try {
    await Promise.all([import('/dist/components/awc-select.js'), import('/dist/components/awc-button.js')]);
    while (hosts.some(host => !host.classList.contains('hydrated') || !host.hasAttribute('data-awc-motion-ready'))) await frame();
    ({ applyWithoutInteractionMotion: motion } = await import('/interaction-motion.mjs'));
    run.pendingButtonChildren = buttons.map(host => [...host.shadowRoot.children]
      .filter(child => child.localName !== 'style')
      .map(child => child.matches(placeholderSlot) ? child.name : child.localName));
    run.upgraded = true;
    await handoff();
  } catch (error) {
    run.errors.push(String(error));
    throw error;
  }
};
