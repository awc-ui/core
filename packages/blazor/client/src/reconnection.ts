import { logUnexpected, type OwnershipWindow } from './ownership';

export const CIRCUIT_CONNECTION_EVENT = 'awc-circuit-connection-changed';

type ConnectionState = 'down' | 'up' | 'cancelled';
interface ReconnectionHandler {
  onConnectionDown(...args: unknown[]): unknown;
  onConnectionUp(...args: unknown[]): unknown;
}
type ReconnectionWindow = OwnershipWindow & {
  Blazor?: { defaultReconnectionHandler?: ReconnectionHandler };
};
const installed = new WeakSet<object>();

/** Decorate the resolved circuit options passed to beforeServerStart only. */
export function installCircuitReconnection(scope: ReconnectionWindow, options: unknown): void {
  if (!options || typeof options !== 'object' || Object.isFrozen(options) || installed.has(options)) return;
  const settings = options as { reconnectionHandler?: ReconnectionHandler };
  const original = settings.reconnectionHandler;
  // Blazor creates its public default after beforeServerStart has finished.
  const delegate = () => original || scope.Blazor!.defaultReconnectionHandler!;
  let interruption: object | undefined;
  function notify(state: ConnectionState): void {
    try {
      scope.document.dispatchEvent(new scope.CustomEvent(CIRCUIT_CONNECTION_EVENT, { detail: { state } }));
    } catch (error) { logUnexpected(scope, error); }
  }
  settings.reconnectionHandler = {
    onConnectionDown(...args) {
      const paused = args[2] === true;
      interruption = paused ? undefined : {};
      notify(paused ? 'cancelled' : 'down');
      const handler = delegate();
      return handler.onConnectionDown.apply(handler, args);
    },
    onConnectionUp(...args) {
      const restored = interruption;
      try {
        const handler = delegate();
        return handler.onConnectionUp.apply(handler, args);
      } finally {
        // A reentrant down/pause must not be completed by this older up callback.
        if (restored && interruption === restored) {
          interruption = undefined;
          notify('up');
        }
      }
    },
  };
  // Never reinstall if a later host initializer intentionally replaces the handler.
  installed.add(options);
}
