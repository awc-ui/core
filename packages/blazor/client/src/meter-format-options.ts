import { PresentationError } from "./protocol/presentation";
import type { WireValue } from "./protocol/messages";

const textOptions = new Set([
  "localeMatcher", "numberingSystem", "style", "currency", "currencyDisplay", "currencySign",
  "unit", "unitDisplay", "roundingPriority", "roundingMode", "trailingZeroDisplay", "notation",
  "compactDisplay", "signDisplay",
]);
const integerOptions = new Set([
  "minimumIntegerDigits", "minimumFractionDigits", "maximumFractionDigits", "minimumSignificantDigits",
  "maximumSignificantDigits", "roundingIncrement",
]);

export interface MeterFormatOptions {
  readonly wire: string | null;
  readonly value: Intl.NumberFormatOptions | undefined;
}

function invalid(): never {
  throw new PresentationError("presentation.properties.formatOptions", "must encode known Intl number format options with scalar values");
}

// Decode only MdMeter's scalar property. Intl and Core retain responsibility
// for interpreting option values and handling unsupported value combinations.
export function readMeterFormatOptions(wire: WireValue | undefined): MeterFormatOptions {
  if (wire == null) return { wire: null, value: undefined };
  if (typeof wire !== "string") return invalid();
  let decoded: unknown;
  try {
    decoded = JSON.parse(wire);
  } catch {
    return invalid();
  }
  if (decoded === null || typeof decoded !== "object" || Array.isArray(decoded)) return invalid();

  for (const [name, value] of Object.entries(decoded)) {
    if (textOptions.has(name) && typeof value === "string") continue;
    if (integerOptions.has(name) && Number.isSafeInteger(value)) continue;
    if (name === "useGrouping" && (typeof value === "boolean" ||
        value === "auto" || value === "always" || value === "min2")) continue;
    return invalid();
  }
  return { wire, value: decoded as Intl.NumberFormatOptions };
}
