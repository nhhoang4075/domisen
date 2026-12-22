// Logic của ô nhập số: cho phép xóa hết để gõ lại, chỉ báo ra ngoài số hợp lệ, và chuẩn hóa khi rời ô.
// Ô <input type="number"> điều khiển trực tiếp bằng số thì không xóa trống được (xóa xong bị trả lại giá trị cũ), nên ô giữ chữ
// đang gõ riêng và chỉ đẩy số hợp lệ lên trên.

export interface NumberRules {
  min?: number;
  max?: number;
  /** Cho phép để trống: ô trống là "không có giá trị" (undefined), không phải ép về số cũ. */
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

/** Đang gõ: có nên báo giá trị lên trên không. Số nằm ngoài khoảng (ví dụ "15" khi đang gõ "150") thì chờ, chưa báo. */
export function typed(text: string, rules: NumberRules): { commit: false } | { commit: true; value: number | undefined } {
  const parsed = parseNumberText(text);
  if (parsed.kind === "empty") return rules.allowEmpty ? { commit: true, value: undefined } : { commit: false };
  if (parsed.kind === "invalid" || !inRange(parsed.value, rules)) return { commit: false };
  return { commit: true, value: parsed.value };
}

/** Rời ô: chuẩn hóa chữ hiện trong ô. Trống không được phép hoặc không phải số thì trả về giá trị hợp lệ gần nhất; ngoài khoảng thì kẹp vào khoảng. */
export function settled(text: string, current: number | undefined, rules: NumberRules): { text: string; commit?: { value: number | undefined } } {
  const parsed = parseNumberText(text);
  if (parsed.kind === "empty" && rules.allowEmpty) return { text: "", commit: { value: undefined } };
  if (parsed.kind !== "number") return { text: formatNumber(current) };
  const value = clamp(parsed.value, rules);
  return { text: String(value), commit: value === current ? undefined : { value } };
}
