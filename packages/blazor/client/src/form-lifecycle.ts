import type { EventSink } from "./listen";

type Draft = boolean | number | string | null;

/** Register on the live host for exactly the lifetime of its control lease. */
export function listenForDiscreteFormLifecycle(
  host: HTMLElement,
  sink: EventSink,
  wireType: "boolean" | "string" | "number",
  readDraft: () => Draft,
  editEvent = "mdChange",
  draftEvent?: string,
): () => void {
  let epoch = 0;
  const markEdit = (event: Event) => {
    if (event.target === host) epoch++;
  };
  const onLifecycle = (event: Event) => {
    if (event.target !== host || !sink.nonEdit) return;
    const { source, value } = (event as CustomEvent<{ source?: unknown; value?: unknown }>).detail ?? {};
    if (source !== "formReset" && source !== "stateRestore") return;
    if (value !== null && typeof value !== "string" && typeof value !== "boolean" && typeof value !== "number") return;
    if (value === null ? wireType !== "number" : typeof value !== wireType) return;
    if (typeof value === "number" && !Number.isFinite(value)) return;
    const current = ++epoch;
    const draft = readDraft();
    sink.nonEdit({ type: "nonEdit", source, value }, () => epoch === current && readDraft() === draft);
  };

  host.addEventListener("awc-form-lifecycle", onLifecycle);
  host.addEventListener(editEvent, markEdit);
  if (draftEvent && draftEvent !== editEvent) host.addEventListener(draftEvent, markEdit);
  if (wireType === "number") host.addEventListener("input", markEdit);
  return () => {
    epoch++;
    host.removeEventListener("awc-form-lifecycle", onLifecycle);
    host.removeEventListener(editEvent, markEdit);
    if (draftEvent && draftEvent !== editEvent) host.removeEventListener(draftEvent, markEdit);
    if (wireType === "number") host.removeEventListener("input", markEdit);
  };
}
