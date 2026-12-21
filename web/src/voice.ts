// Hiểu câu lệnh nói tiếng Việt (chữ do Web Speech API nghe được) thành lệnh thiết bị hoặc đổi chế độ. Thuần, có test.
// Ví dụ: "bật đèn trần", "đèn ngủ 30 phần trăm", "mở cửa", "thu giàn phơi", "chế độ đi ngủ".

import type { Mode } from "../../server/src/core/modes.ts";

export type VoiceIntent =
  | { kind: "command"; deviceId: string; command: Record<string, unknown> }
  | { kind: "mode"; mode: Mode };

/** Tên gọi của thiết bị. Tên dài đứng trước để "quạt hút" không bị hiểu là "quạt". */
const DEVICE_NAMES: [string, string][] = [
  ["quạt hút", "kitchen/exhaust-fan"],
  ["quạt bếp", "kitchen/exhaust-fan"],
  ["quạt", "living/fan"],
  ["đèn ngủ", "bedroom/night-light"],
  ["đèn trần", "living/ceiling-light"],
  ["đèn phòng khách", "living/ceiling-light"],
  ["đèn", "living/ceiling-light"],
  ["giàn phơi", "balcony/clothesline"],
  ["dàn phơi", "balcony/clothesline"],
  ["cửa chính", "entrance/door"],
  ["cửa", "entrance/door"],
  ["còi", "house/alarm"],
];

const MODE_NAMES: [string, Mode][] = [
  ["về nhà", "home"],
  ["đi ngủ", "sleep"],
  ["tiếp khách", "guest"],
  ["vắng nhà", "away"],
  ["ra ngoài", "away"],
];

const has = (text: string, word: string) => new RegExp(`(^|\\s)${word}(\\s|$)`).test(text);

export function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[.,!?;:]/g, " ").replace(/\s+/g, " ").trim();
}

export function parseVoice(raw: string): VoiceIntent | null {
  const text = normalize(raw);
  if (!text) return null;

  // "cửa sổ" chỉ có cảm biến, không điều khiển được: đừng hiểu nhầm là cửa chính.
  if (has(text, "cửa sổ")) return null;

  for (const [name, mode] of MODE_NAMES) {
    if (has(text, name) && (has(text, "chế độ") || !DEVICE_NAMES.some(([d]) => has(text, d)))) return { kind: "mode", mode };
  }

  const found = DEVICE_NAMES.find(([name]) => has(text, name));
  if (!found) return null;
  const deviceId = found[1];

  const percent = text.match(/(\d{1,3})\s*(%|phần trăm)/);
  const level = percent ? Math.min(100, Number(percent[1])) : undefined;
  const off = has(text, "tắt");
  const on = has(text, "bật") || has(text, "mở");

  switch (deviceId) {
    case "entrance/door":
      if (has(text, "đóng")) return { kind: "command", deviceId, command: { position: "closed" } };
      if (has(text, "mở")) return { kind: "command", deviceId, command: { position: "open" } };
      return null;
    case "balcony/clothesline":
      if (has(text, "thu") || has(text, "cất")) return { kind: "command", deviceId, command: { position: "in" } };
      if ((has(text, "đưa") || has(text, "kéo")) && has(text, "ra")) return { kind: "command", deviceId, command: { position: "out" } };
      return null;
    case "kitchen/exhaust-fan":
    case "house/alarm":
      if (off) return { kind: "command", deviceId, command: { on: false } };
      if (on) return { kind: "command", deviceId, command: { on: true } };
      return null;
    default:
      // Đèn trần, đèn ngủ, quạt phòng khách: bật, tắt, chỉnh mức.
      if (off) return { kind: "command", deviceId, command: { on: false } };
      if (level !== undefined) return { kind: "command", deviceId, command: { on: level > 0, level } };
      if (on) return { kind: "command", deviceId, command: { on: true } };
      return null;
  }
}
