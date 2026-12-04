import type { JsonValue, MethodCallMessage, MethodResultMessage } from "./protocol/messages";

type TextFieldMethods = {
  setFocus(): Promise<void>;
  select(): Promise<void>;
  setCustomValidity(message: string): Promise<void>;
  checkValidity(): Promise<boolean>;
  reportValidity(): Promise<boolean>;
};

type Invoke = () => Promise<null | boolean>;
export type PrepareMethod = (name: string, args: readonly JsonValue[]) => Invoke | undefined;
type Prepare = (host: TextFieldMethods, args: readonly JsonValue[]) => Invoke | undefined;

function noArgs(invoke: (host: TextFieldMethods) => Promise<null | boolean>): Prepare {
  return (host, args) => args.length === 0 ? () => invoke(host) : undefined;
}

async function voidResult(result: Promise<void>): Promise<null> {
  if (await result !== undefined) throw new TypeError("Invalid Core method result");
  return null;
}

// Audited against the MdTextField JsonDocs signatures and returns. Methods
// returning objects (getValidity) or DOM references (getInputElement) are deferred.
const methods: Readonly<Partial<Record<string, Prepare>>> = {
  setFocus: noArgs(host => voidResult(host.setFocus())),
  select: noArgs(host => voidResult(host.select())),
  checkValidity: noArgs(host => host.checkValidity()),
  reportValidity: noArgs(host => host.reportValidity()),
  setCustomValidity(host, args) {
    const [message] = args;
    if (args.length === 1 && typeof message === "string") {
      return () => voidResult(host.setCustomValidity(message));
    }
  },
};

const MAX_PENDING_CALLS = 32;

interface Call {
  start(): void;
  failReadiness(): MethodResultMessage | undefined;
  cancel(): void;
}

export interface TextFieldMethodDispatcher {
  /** Undefined means the owning connection was released and must send no reply. */
  dispatch(message: MethodCallMessage): Promise<MethodResultMessage | undefined>;
  /** Call once the current connection has applied the first snapshot to the ready Core host. */
  markReady(): void;
  /** Terminal startup failure. Send these replies before releasing the connection. */
  failReadiness(): MethodResultMessage[];
  release(): void;
}

export interface MethodClock {
  now(): number;
  setTimeout(callback: () => void, delay: number): number;
  clearTimeout(handle: number): void;
}

/** One dispatcher per MdTextField connection. The ceiling is MdHead's assetFailureMs. */
export function createTextFieldMethodDispatcher(
  host: HTMLElement, readinessMs: number, clock: MethodClock,
): TextFieldMethodDispatcher {
  return createMethodDispatcher(host, readinessMs, clock, (name, args) =>
    Object.hasOwn(methods, name) ? methods[name]?.(host as HTMLElement & TextFieldMethods, args) : undefined);
}

/** Binds an audited Core method table to the readiness and connection lifetime. */
export function createMethodDispatcher(
  host: HTMLElement, readinessMs: number, clock: MethodClock, prepare: PrepareMethod,
): TextFieldMethodDispatcher {
  if (!Number.isInteger(readinessMs) || readinessMs < 1 || readinessMs > 2_147_483_647) {
    throw new RangeError("Invalid method readiness ceiling");
  }

  const calls = new Set<Call>();
  let ready = false;
  let released = false;
  let failed = false;

  function dispatch({ correlationId, name, args }: MethodCallMessage): Promise<MethodResultMessage | undefined> {
    if (released) return Promise.resolve(undefined);

    const reply = { type: "methodResult", correlationId } as const;
    const invoke = prepare(name, args);
    if (!invoke) return Promise.resolve({ ...reply, status: "error" });

    if (failed) return Promise.resolve({ ...reply, status: "notReady" });
    if (calls.size >= MAX_PENDING_CALLS) return Promise.resolve({ ...reply, status: "error" });

    const deadline = ready ? undefined : clock.now() + readinessMs;
    return new Promise(resolve => {
      let timer: number | undefined;
      let started = false;

      function finish(result?: MethodResultMessage): void {
        if (!calls.delete(call)) return;
        if (timer !== undefined) clock.clearTimeout(timer);
        resolve(result);
      }

      function expire(): void {
        finish({ ...reply, status: "notReady" });
      }

      async function run(invoke: Invoke): Promise<void> {
        try {
          const result = await invoke();
          if (result !== null && typeof result !== "boolean") throw new TypeError("Invalid Core method result");
          finish({ ...reply, status: "ok", result });
        } catch {
          finish({ ...reply, status: "error" });
        }
      }

      const call: Call = {
        start() {
          if (started || !calls.has(call)) return;
          // A ready notification can run ahead of an already-overdue timer.
          if (!host.isConnected || (deadline !== undefined && clock.now() >= deadline)) {
            expire();
            return;
          }
          started = true;
          if (timer !== undefined) clock.clearTimeout(timer);
          void run(invoke);
        },
        failReadiness() {
          if (started || !calls.has(call)) return;
          finish();
          return { ...reply, status: "notReady" };
        },
        cancel: () => finish(),
      };

      function wait(deadline: number): void {
        const remaining = deadline - clock.now();
        if (remaining <= 0) expire();
        else timer = clock.setTimeout(() => wait(deadline), Math.ceil(remaining));
      }

      calls.add(call);
      if (deadline === undefined) call.start();
      else wait(deadline);
    });
  }

  return {
    dispatch,
    markReady() {
      if (ready || released || failed) return;
      ready = true;
      for (const call of calls) call.start();
    },
    failReadiness() {
      if (released || failed) return [];
      failed = true;
      const replies: MethodResultMessage[] = [];
      for (const call of calls) {
        const reply = call.failReadiness();
        if (reply) replies.push(reply);
      }
      return replies;
    },
    release() {
      if (released) return;
      released = true;
      for (const call of calls) call.cancel();
    },
  };
}
