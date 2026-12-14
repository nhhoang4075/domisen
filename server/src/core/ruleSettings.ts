// Cài đặt của các luật tự động cố định: bật tắt từng luật và các ngưỡng. Thuần, không lưu.
// Giá trị mặc định ghi ở docs/server.md (mục "Luật tự động cố định"), chủ dự án đổi được trên web.

export interface FixedRuleSettings {
  /** Trời tối và có người thì bật đèn trần. */
  autoLight: { enabled: boolean; level: number; offAfterMinutes: number };
  /** Nóng thì bật quạt phòng khách, mát lại thì tắt (có trễ). */
  autoFan: { enabled: boolean; onAtOrAbove: number; offBelow: number; level: number };
  /** Trời tối thì đóng rèm. */
  autoCurtain: { enabled: boolean };
  /** Trời mưa thì thu giàn phơi vào. */
  autoClothesline: { enabled: boolean };
}

export const DEFAULT_RULE_SETTINGS: FixedRuleSettings = {
  autoLight: { enabled: true, level: 80, offAfterMinutes: 3 },
  autoFan: { enabled: true, onAtOrAbove: 30, offBelow: 29, level: 100 },
  autoCurtain: { enabled: true },
  autoClothesline: { enabled: true },
};

export type SettingsResult = { ok: true; settings: FixedRuleSettings } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Ghép `patch` (một phần cài đặt, ví dụ `{"autoFan":{"onAtOrAbove":28}}`) vào `current` rồi kiểm tra.
 * Khóa lạ hoặc giá trị sai thì báo lỗi, không đổi gì.
 */
export function mergeRuleSettings(current: FixedRuleSettings, patch: unknown): SettingsResult {
  if (!isObject(patch)) return { ok: false, error: "cài đặt phải là một đối tượng JSON" };
  const next = structuredClone(current) as unknown as Record<string, Record<string, unknown>>;
  for (const [rule, values] of Object.entries(patch)) {
    const target = next[rule];
    if (!target) return { ok: false, error: `không có luật ${rule}` };
    if (!isObject(values)) return { ok: false, error: `${rule} phải là một đối tượng JSON` };
    for (const [key, value] of Object.entries(values)) {
      if (!(key in target)) return { ok: false, error: `${rule} không có trường ${key}` };
      if (typeof value !== typeof target[key]) return { ok: false, error: `${rule}.${key} sai kiểu` };
      target[key] = value;
    }
  }
  const settings = next as unknown as FixedRuleSettings;
  const error = validate(settings);
  return error ? { ok: false, error } : { ok: true, settings };
}

/** Cài đặt đã lưu (có thể thiếu trường do bản cũ) ghép lên mặc định. Lưu sai thì dùng mặc định. */
export function loadRuleSettings(saved: unknown): FixedRuleSettings {
  if (!isObject(saved)) return structuredClone(DEFAULT_RULE_SETTINGS);
  const merged = structuredClone(DEFAULT_RULE_SETTINGS) as unknown as Record<string, Record<string, unknown>>;
  for (const [rule, values] of Object.entries(saved)) {
    const target = merged[rule];
    if (!target || !isObject(values)) continue;
    for (const [key, value] of Object.entries(values)) {
      if (key in target && typeof value === typeof target[key]) target[key] = value;
    }
  }
  const settings = merged as unknown as FixedRuleSettings;
  return validate(settings) ? structuredClone(DEFAULT_RULE_SETTINGS) : settings;
}

function validate(s: FixedRuleSettings): string | null {
  const level = (v: number) => Number.isInteger(v) && v >= 1 && v <= 100;
  if (!level(s.autoLight.level)) return "autoLight.level phải là số nguyên từ 1 đến 100";
  if (!Number.isInteger(s.autoLight.offAfterMinutes) || s.autoLight.offAfterMinutes < 1 || s.autoLight.offAfterMinutes > 120) {
    return "autoLight.offAfterMinutes phải là số nguyên từ 1 đến 120";
  }
  if (!level(s.autoFan.level)) return "autoFan.level phải là số nguyên từ 1 đến 100";
  const { onAtOrAbove, offBelow } = s.autoFan;
  if (![onAtOrAbove, offBelow].every((t) => Number.isFinite(t) && t >= 0 && t <= 60)) {
    return "ngưỡng nhiệt độ phải từ 0 đến 60 độ C";
  }
  if (!(offBelow < onAtOrAbove)) return "autoFan.offBelow phải nhỏ hơn autoFan.onAtOrAbove để quạt không bật tắt liên tục";
  return null;
}
