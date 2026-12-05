import { Build } from '@stencil/core';
import { MockWindow } from '@stencil/core/mock-doc';
import {
  beginInitialInteractionMotion as begin,
  completeInitialInteractionMotion as loaded,
  initialInteractionMotionRendered as rendered,
  reconnectInteractionMotion as reconnect,
  disconnectInteractionMotion as disconnect,
  canAnimateInteraction as canAnimate,
  prepareInteractionUpdate,
  suppressInteractionMotion,
} from './initial-motion';

// Exercise the lifecycle side of the boundary. The built-browser suite
// checks that the separately published dispatcher reaches these operations.
const capabilityKey = Symbol.for('@awc-ui/core/interaction-motion/v1');
interface MotionOperations {
  run(element: HTMLElement, apply: (() => void) | null): boolean;
}
const capability = (element: HTMLElement): MotionOperations | undefined =>
  Object.getOwnPropertyDescriptor(element, capabilityKey)?.value;
const ready = 'data-awc-motion-ready';

describe('initial interaction motion', () => {
  let originalBrowser: boolean;
  let fixtureWindow: Window;
  let fixtureDocument: Document;
  let capture: Map<string, EventListener>;
  let sequence: number;
  let callbacks: Map<number, FrameRequestCallback>;
  let elements: HTMLElement[];

  const frame = async () => {
    const work = [...callbacks.values()];
    callbacks.clear();
    work.forEach(callback => callback(0));
    await Promise.resolve();
  };
  const control = (owner: HTMLElement = fixtureDocument.body) => {
    const element = fixtureDocument.createElement('div');
    owner.appendChild(element);
    elements.push(element);
    begin(element);
    rendered(element);
    return element;
  };
  const click = (element: HTMLElement, trusted = true) => {
    const event = new MouseEvent('click', { bubbles: true, composed: true });
    Object.defineProperty(event, 'isTrusted', { value: trusted });
    const path: EventTarget[] = [element];
    for (let node = element.parentNode; node; node = node.parentNode) path.push(node);
    Object.defineProperty(event, 'composedPath', { value: () => path });
    Object.defineProperty(event, 'eventPhase', { configurable: true, value: 1 });
    capture.get('click')?.(event);
    element.dispatchEvent(event);
    Object.defineProperty(event, 'eventPhase', { value: 0 });
  };

  beforeEach(() => {
    originalBrowser = Build.isBrowser;
    Build.isBrowser = true;
    fixtureWindow = new MockWindow() as unknown as Window;
    fixtureDocument = fixtureWindow.document;
    capture = new Map();
    jest.spyOn(fixtureDocument, 'addEventListener').mockImplementation((type, listener) => {
      if (typeof listener === 'function') capture.set(type, listener as EventListener);
    });
    sequence = 0;
    callbacks = new Map();
    elements = [];
    fixtureWindow.requestAnimationFrame = callback => { callbacks.set(++sequence, callback); return sequence; };
    fixtureWindow.cancelAnimationFrame = id => { callbacks.delete(id); };
    fixtureWindow.matchMedia = jest.fn().mockReturnValue({ matches: false });
  });

  afterEach(async () => {
    elements.forEach(element => { disconnect(element); element.remove(); });
    await Promise.resolve();
    Build.isBrowser = originalBrowser;
  });

  it('does not serialize browser readiness or schedule frames during SSR', async () => {
    Build.isBrowser = false;
    const element = control();
    loaded(element);
    expect(element.hasAttribute(ready)).toBe(false);
    expect(capability(element)).toBeUndefined();
    expect(callbacks.size).toBe(0);
  });

  it('commits the initial style baseline before enabling subsequent motion', async () => {
    const element = control();
    loaded(element);
    expect(canAnimate(element)).toBe(false);
    await frame();
    expect(canAnimate(element)).toBe(false);
    await frame();
    expect(canAnimate(element)).toBe(true);
    expect(callbacks.size).toBe(0);
  });

  it('includes initial reconciliation renders in the same quiet baseline', async () => {
    const element = control(); loaded(element); await frame();
    rendered(element);
    await frame(); expect(canAnimate(element)).toBe(false);
    await frame(); expect(canAnimate(element)).toBe(true);
  });

  it('waits for an initially asynchronous owner before arming its child', async () => {
    const owner = control();
    const child = control(owner); loaded(child);
    await frame(); await frame();
    expect(canAnimate(child)).toBe(false);
    expect(callbacks.size).toBe(0);
    loaded(owner); await frame(); await frame();
    expect(canAnimate(owner)).toBe(true);
    expect(canAnimate(child)).toBe(true);
  });

  it('quiets already-upgraded children when their owner first adopts them', async () => {
    const owner = fixtureDocument.createElement('div'); fixtureDocument.body.appendChild(owner); elements.push(owner);
    const child = control(owner); loaded(child); await frame(); await frame();
    expect(canAnimate(child)).toBe(true);
    begin(owner); rendered(owner);
    expect(canAnimate(child)).toBe(false);
    loaded(owner); await frame(); await frame();
    expect(canAnimate(child)).toBe(true);
  });

  it('quiets an upgraded destination forwarded through a slot during owner adoption', async () => {
    const owner = fixtureDocument.createElement('div');
    fixtureDocument.body.appendChild(owner);
    elements.push(owner);
    const slot = fixtureDocument.createElement('slot');
    owner.appendChild(slot);
    const child = control();
    Object.defineProperty(slot, 'assignedElements', { value: () => [child] });
    Object.defineProperty(child, 'assignedSlot', { value: slot });
    loaded(child);
    await frame(); await frame();
    expect(canAnimate(child)).toBe(true);

    begin(owner);
    rendered(owner);
    expect(child.hasAttribute('data-awc-motion-ready')).toBe(false);
    await frame(); await frame();
    expect(canAnimate(child)).toBe(false);

    loaded(owner);
    await frame(); await frame();
    expect(canAnimate(child)).toBe(true);
  });

  it('arms the first real input without arming an unrelated pending sibling', async () => {
    const first = control(); const sibling = control(); loaded(first); loaded(sibling);
    first.addEventListener('click', () => expect(canAnimate(first)).toBe(true));
    click(first);
    expect(canAnimate(first)).toBe(true);
    // Input provenance is only consumed by the destination which changes.
    expect(sibling.hasAttribute('data-awc-motion-ready')).toBe(false);
  });

  it('recognizes synchronous control updates from an external native opener', async () => {
    const destination = control(); const other = control(); loaded(destination); loaded(other);
    const opener = fixtureDocument.createElement('button'); fixtureDocument.body.appendChild(opener); elements.push(opener);
    opener.addEventListener('click', async () => { prepareInteractionUpdate(destination); });
    click(opener);
    expect(destination.hasAttribute('data-awc-motion-ready')).toBe(true);
    expect(other.hasAttribute('data-awc-motion-ready')).toBe(false);
  });

  it('retains the outer dispatch after a nested click returns', () => {
    const destination = control(); loaded(destination);
    const opener = fixtureDocument.createElement('button');
    const relay = fixtureDocument.createElement('span');
    fixtureDocument.body.append(opener, relay);
    elements.push(opener, relay);
    opener.addEventListener('click', () => {
      click(relay);
      prepareInteractionUpdate(destination);
    });

    click(opener);
    expect(destination.hasAttribute('data-awc-motion-ready')).toBe(true);
  });

  it('resumes a pending baseline after disconnect and reconnect', async () => {
    const element = control(); loaded(element); await frame();
    disconnect(element); element.remove();
    expect(callbacks.size).toBe(0);
    fixtureDocument.body.appendChild(element); reconnect(element);
    await frame(); await frame(); expect(canAnimate(element)).toBe(true);
  });

  it('commits an already-rendered baseline when adopted before the old document is discarded', () => {
    const element = control(); loaded(element);
    disconnect(element);
    const destination = new MockWindow() as unknown as Window;
    destination.document.body.appendChild(element);
    reconnect(element);
    expect(element.ownerDocument).toBe(destination.document);
    expect(element.hasAttribute('data-awc-motion-ready')).toBe(true);
    expect(callbacks.size).toBe(0);
  });

  it('preserves readiness on an ordinary DOM move without scheduling work', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    disconnect(element); element.remove(); fixtureDocument.body.appendChild(element); reconnect(element);
    expect(canAnimate(element)).toBe(true);
    expect(callbacks.size).toBe(0);
  });

  it('suspends initial external-owner snapshots and then restores later motion', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    suppressInteractionMotion(element);
    expect(canAnimate(element)).toBe(false);
    rendered(element); await frame(); await frame();
    expect(canAnimate(element)).toBe(true);
  });

  it('accepts connected loaded hosts and keeps the same capability across reconnects', async () => {
    const element = control();
    const operations = capability(element)!;
    const apply = jest.fn();
    element.classList.add('consumer', 'hydrated');
    expect(Object.getOwnPropertyDescriptor(element, capabilityKey)?.enumerable).toBe(false);
    expect(operations.run(element, apply)).toBe(false);
    expect(operations.run(element, null)).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(callbacks.size).toBe(0);

    loaded(element);
    expect(operations.run(element, apply)).toBe(true);
    expect(apply).toHaveBeenCalledTimes(1);
    await frame(); await frame();

    disconnect(element);
    element.remove();
    element.classList.remove('hydrated');
    element.removeAttribute(ready);
    expect(operations.run(element, apply)).toBe(false);
    expect(operations.run(element, null)).toBe(false);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(element.classList.contains('hydrated')).toBe(false);
    expect(element.hasAttribute(ready)).toBe(false);

    fixtureDocument.body.appendChild(element);
    reconnect(element);
    expect(capability(element)).toBe(operations);
    expect(operations.run(element, null)).toBe(true);
    expect(element.className).toBe('consumer hydrated');
    expect(element.hasAttribute(ready)).toBe(true);
    expect(callbacks.size).toBe(0);
  });

  it('rejects untracked lookalikes even when called through a live capability', () => {
    const element = control(); loaded(element);
    element.classList.add('consumer', 'hydrated');
    const lookalike = element.cloneNode(true) as HTMLElement;
    fixtureDocument.body.appendChild(lookalike);
    elements.push(lookalike);
    const apply = jest.fn();
    const operations = capability(element)!;

    expect(capability(lookalike)).toBeUndefined();
    expect(operations.run(lookalike, apply)).toBe(false);
    expect(operations.run(lookalike, null)).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(lookalike.outerHTML).toBe(element.outerHTML);
  });

  it('repairs a ready host idempotently and a quiet host without moving its fence', async () => {
    const owner = control(); const child = control(owner);
    loaded(owner); loaded(child); await frame(); await frame();
    const operations = capability(owner)!;
    owner.classList.add('consumer');
    owner.removeAttribute(ready);
    child.removeAttribute(ready);
    const setAttribute = jest.spyOn(owner, 'setAttribute');
    const writeAttribute = jest.spyOn(owner, 'setAttributeNS');

    expect(operations.run(owner, null)).toBe(true);
    expect(operations.run(owner, null)).toBe(true);
    expect(owner.hasAttribute(ready)).toBe(true);
    expect(child.hasAttribute(ready)).toBe(false);
    expect(writeAttribute.mock.calls.filter(([, name]) => name === 'class')).toEqual([[null, 'class', 'consumer hydrated']]);
    expect(setAttribute.mock.calls.filter(([name]) => name === ready)).toEqual([[ready, '']]);
    expect(callbacks.size).toBe(0);

    expect(operations.run(owner, () => {})).toBe(true);
    await frame();
    const pendingFrame = [...callbacks.keys()];
    expect(pendingFrame).toHaveLength(1);
    owner.classList.remove('hydrated');
    expect(operations.run(owner, null)).toBe(true);
    expect(owner.className).toBe('consumer hydrated');
    expect(owner.hasAttribute(ready)).toBe(false);
    expect(child.hasAttribute(ready)).toBe(false);
    expect([...callbacks.keys()]).toEqual(pendingFrame);
    await frame();
    expect(owner.hasAttribute(ready)).toBe(true);
    expect(child.hasAttribute(ready)).toBe(true);
    expect(callbacks.size).toBe(0);
  });

  it('keeps a composed subtree quiet through nested snapshots and input dispatch', async () => {
    const owner = control();
    const shadow = owner.attachShadow({ mode: 'open' });
    const slot = fixtureDocument.createElement('slot');
    shadow.appendChild(slot);
    const child = control(owner);
    Object.defineProperty(slot, 'assignedElements', { value: () => [child] });
    Object.defineProperty(child, 'assignedSlot', { value: slot });
    loaded(owner); loaded(child); await frame(); await frame();
    const operations = capability(owner)!;
    const unrelated = control(); loaded(unrelated);
    const opener = fixtureDocument.createElement('button');
    fixtureDocument.body.appendChild(opener);
    elements.push(opener);

    const callback = jest.fn(() => {
      expect(owner.hasAttribute(ready)).toBe(false);
      expect(child.hasAttribute(ready)).toBe(false);
      expect(operations.run(owner, () => click(child))).toBe(true);
      prepareInteractionUpdate(child);
      expect(canAnimate(owner)).toBe(false);
      expect(canAnimate(child)).toBe(false);
      prepareInteractionUpdate(unrelated);
      expect(canAnimate(unrelated)).toBe(true);
    });
    opener.addEventListener('click', () => {
      expect(operations.run(owner, callback)).toBe(true);
    });
    click(opener);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(child.hasAttribute(ready)).toBe(false);

    click(child);
    expect(canAnimate(owner)).toBe(true);
    expect(canAnimate(child)).toBe(true);
  });

  it('keeps the fence through later handlers and synthetic input, then accepts a fresh trusted action', async () => {
    const owner = control(); const child = control(owner);
    loaded(owner); loaded(child); await frame(); await frame();
    const opener = fixtureDocument.createElement('button');
    fixtureDocument.body.appendChild(opener);
    elements.push(opener);
    loaded(control()); // Keep input capture active before the initiating click.
    const assertQuiet = () => {
      expect(owner.hasAttribute(ready)).toBe(false);
      expect(child.hasAttribute(ready)).toBe(false);
    };

    opener.addEventListener('click', () => {
      expect(capability(owner)!.run(owner, () => {})).toBe(true);
      click(child, false);
      assertQuiet();
    });
    opener.addEventListener('click', () => {
      prepareInteractionUpdate(child);
      expect(canAnimate(child)).toBe(false);
      assertQuiet();
    });

    click(opener);
    click(child, false);
    assertQuiet();
    click(owner);
    expect(canAnimate(owner)).toBe(true);
    click(child, false);
    expect(canAnimate(child)).toBe(false);
    click(child);
    expect(canAnimate(child)).toBe(true);
  });

  it('propagates a snapshot exception and lets the pending frame recover motion', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    const failure = new Error('snapshot failed');
    try {
      capability(element)!.run(element, () => { throw failure; });
      throw new Error('snapshot did not throw');
    } catch (error) {
      expect(error).toBe(failure);
    }
    expect(canAnimate(element)).toBe(false);
    expect(callbacks.size).toBe(1);
    await frame(); await frame();
    expect(canAnimate(element)).toBe(true);
  });

  it('finishes an adopted snapshot in the destination document', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    const operations = capability(element)!;
    const destination = new MockWindow() as unknown as Window;
    destination.requestAnimationFrame = fixtureWindow.requestAnimationFrame;
    destination.cancelAnimationFrame = fixtureWindow.cancelAnimationFrame;

    expect(operations.run(element, () => {
      disconnect(element);
      destination.document.body.appendChild(element);
      reconnect(element);
      expect(element.hasAttribute(ready)).toBe(false);
    })).toBe(true);
    expect(element.ownerDocument).toBe(destination.document);
    expect(capability(element)).toBe(operations);
    await frame(); await frame();
    expect(element.hasAttribute(ready)).toBe(true);
  });

  it('does no layout read for input after the initial baseline has settled', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    const layout = jest.spyOn(element, 'getBoundingClientRect');
    click(element);
    expect(layout).not.toHaveBeenCalled();
  });

  it('does not arm detached feedback or reduced-motion interaction keyframes', async () => {
    const element = control(); loaded(element); await frame(); await frame();
    fixtureWindow.matchMedia = jest.fn().mockReturnValue({ matches: true });
    expect(canAnimate(element)).toBe(false);
    fixtureWindow.matchMedia = jest.fn().mockReturnValue({ matches: false });
    disconnect(element); element.remove();
    expect(canAnimate(element)).toBe(false);
  });
});
