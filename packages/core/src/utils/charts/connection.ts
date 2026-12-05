import { mdChartThemeFingerprint, watchMdChartTheme } from './theme';

/** Keeps the Core canvas alive through a retained DOM move, but retires a detached chart. */
export class ChartConnection {
  private initialized = false;
  private active?: { document: Document; theme: string; stopTheme: () => void };

  constructor(
    private readonly host: () => HTMLElement,
    private readonly mount: (restoring: boolean) => void,
    private readonly dispose: () => void,
    private readonly repaint: () => void,
  ) {}

  loaded(): void {
    this.initialized = true;
    this.attach(false);
  }

  connected(): void {
    if (this.initialized) this.attach(true);
  }

  disconnected(): void {
    const active = this.active;
    if (!active) return;

    // A normal keyed move disconnects and reconnects before this microtask.
    queueMicrotask(() => {
      if (this.active === active && !this.host().isConnected) {
        this.active = undefined;
        active.stopTheme();
        this.dispose();
      }
    });
  }

  private attach(restoring: boolean): void {
    const host = this.host();
    if (!host.isConnected) return;
    const previous = this.active;
    previous?.stopTheme();
    const retained = previous?.document === host.ownerDocument;
    if (previous && !retained) this.dispose();

    const active = {
      document: host.ownerDocument,
      theme: mdChartThemeFingerprint(host),
      stopTheme: watchMdChartTheme(host, () => {
        active.theme = mdChartThemeFingerprint(host);
        this.repaint();
      }),
    };
    this.active = active;

    // Rebind after a move so a different ancestor's palette stays observable.
    if (retained) {
      if (previous.theme !== active.theme) this.repaint();
    } else {
      this.mount(restoring);
    }
  }
}

/** Descriptor captures allocate new arrays/records even when their field values are unchanged. */
export function sameChartInput(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
  if (left instanceof Date && right instanceof Date) return Object.is(left.getTime(), right.getTime());
  if (Array.isArray(left) && Array.isArray(right) && left.length !== right.length) return false;
  const a = left as Record<string, unknown>, b = right as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.prototype.hasOwnProperty.call(b, key) && sameChartInput(a[key], b[key]));
}
