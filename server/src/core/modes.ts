// Bốn chế độ một chạm và việc mỗi chế độ làm. Thuần: chỉ trả danh sách lệnh, không gửi.
// Mô tả: docs/server.md, mục "Chế độ". Tên chế độ trong MQTT: docs/mqtt-topics.md (domisen/mode/set).

import type { Command } from "./commands.ts";

export type Mode = "home" | "sleep" | "guest" | "away";

export const MODES: readonly { id: Mode; label: string }[] = [
  { id: "home", label: "Về nhà" },
  { id: "sleep", label: "Đi ngủ" },
  { id: "guest", label: "Tiếp khách" },
  { id: "away", label: "Vắng nhà" },
];

export const DEFAULT_MODE: Mode = "home";

/** Trắng ấm, giống màu mặc định của đèn màu trong firmware. */
export const WARM_WHITE = "#FFB46B";

/** Cửa mở do chế độ "Về nhà" tự đóng sau bấy nhiêu giây. */
export const DOOR_AUTO_CLOSE_SECONDS = 10;

/** Bật "Vắng nhà" rồi bấy nhiêu giây sau mới canh chống trộm, để người trong nhà kịp ra ngoài. */
export const ARM_DELAY_SECONDS = 10;

export function isMode(value: unknown): value is Mode {
  return MODES.some((m) => m.id === value);
}

export function modeLabel(mode: Mode): string {
  return MODES.find((m) => m.id === mode)?.label ?? mode;
}

/** Đọc nội dung `domisen/mode/set`: `{"mode":"away"}`, hoặc chữ trần `away` cho tiện gõ trong MQTTX. */
export function parseModePayload(payload: string): Mode | null {
  const text = payload.trim();
  if (isMode(text)) return text;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === "object" && value !== null && isMode((value as { mode?: unknown }).mode)) {
      return (value as { mode: Mode }).mode;
    }
  } catch {
    // không phải JSON
  }
  return null;
}

export interface ModeAction {
  deviceId: string;
  command: Command;
}

const a = (deviceId: string, command: Command): ModeAction => ({ deviceId, command });

/** Lệnh gửi khi vào chế độ. Thiết bị không có trong danh sách thì giữ nguyên. */
export function modeActions(mode: Mode): ModeAction[] {
  switch (mode) {
    case "home":
      return [
        a("entrance/door", { position: "open" }),
        a("entrance/display", { text: "Chào mừng\nvề nhà" }),
        a("living/ceiling-light", { on: true, level: 80 }),
        a("living/curtain", { position: "open" }),
        a("living/mood-light", { on: true, color: WARM_WHITE, level: 60 }),
        a("bedroom/night-light", { on: false }),
      ];
    case "sleep":
      return [
        a("living/ceiling-light", { on: false }),
        a("living/mood-light", { on: false }),
        a("bedroom/night-light", { on: true, level: 20 }),
        a("living/curtain", { position: "closed" }),
        a("entrance/door", { position: "closed" }),
        a("entrance/display", { text: "Chúc ngủ ngon" }),
      ];
    case "guest":
      return [
        a("living/ceiling-light", { on: true, level: 100 }),
        a("living/curtain", { position: "open" }),
        a("living/fan", { on: true, level: 60 }),
        a("living/mood-light", { on: true, color: WARM_WHITE, level: 100 }),
        a("entrance/display", { text: "Xin chào\nquý khách" }),
      ];
    case "away":
      return [
        a("living/ceiling-light", { on: false }),
        a("bedroom/night-light", { on: false }),
        a("living/mood-light", { on: false }),
        a("living/fan", { on: false }),
        a("living/curtain", { position: "closed" }),
        a("entrance/door", { position: "closed" }),
        a("entrance/display", { text: "Vắng nhà" }),
      ];
  }
}

/** Luật tự động cố định nào bị tạm dừng trong chế độ này. */
export function pausedRules(mode: Mode): string[] {
  if (mode === "sleep") return ["autoLight"];
  if (mode === "away") return ["autoLight", "autoFan"];
  return [];
}
