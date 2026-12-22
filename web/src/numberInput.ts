export interface NumberRules {
  min?: number;
  max?: number;
  allowEmpty?: boolean;
}

export type Parsed = { kind: "empty" } | { kind: "invalid" } | { kind: "number"; value: number };

export function parseNumberText(text: string): Parsed {
  if (text.trim() === "") return { kind: "empty" };
  const value = Number(text);
  return Number.isFinite(value) ? { kind: "number", value } : { kind: "invalid" };
}

const inRange = (n: number, { min, max }: NumberRules) => (min === undefined || n >= min) && (max === undefined || n <= max);
const clamp = (n: number, { min, max }: NumberRules) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));

export function formatNumber(value: number | undefined): string {
  return value === undefined ? "" : String(value);
}

export function typed(text: string, rules: NumberRules): { commit: false } | { commit: true; value: number | undefined } {
  const parsed = parseNumberText(text);
  if (parsed.kind === "empty") return rules.allowEmpty ? { commit: true, value: undefined } : { commit: false };
  if (parsed.kind === "invalid" || !inRange(parsed.value, rules)) return { commit: false };
  return { commit: true, value: parsed.value };
}

export function settled(text: string, current: number | undefined, rules: NumberRules): { text: string; commit?: { value: number | undefined } } {
  const parsed = parseNumberText(text);
  if (parsed.kind === "empty" && rules.allowEmpty) return { text: "", commit: { value: undefined } };
  if (parsed.kind !== "number") return { text: formatNumber(current) };
  const value = clamp(parsed.value, rules);
  return { text: String(value), commit: value === current ? undefined : { value } };
}
