// Câu tiếng Việt mô tả luật người dùng, và vài luật mẫu lấy từ kế hoạch (docs/plan). Thuần, có test.

import { describeCommand } from "../../server/src/core/describe.ts";
import { findDevice } from "../../server/src/core/devices.ts";
import type { Action, Condition, RuleInput } from "../../server/src/core/userRules.ts";
import { MODE_BUTTONS } from "./components/ModeBar.tsx";
import { positionLabel } from "./shared.ts";

export type { Action, Condition, RuleInput, UserRule } from "../../server/src/core/userRules.ts";

const FIELD_LABELS: Record<string, string> = {
  temp: "nhiệt độ",
  humidity: "độ ẩm",
  motion: "chuyển động",
  open: "cửa sổ mở",
  raining: "trời mưa",
  pressed: "nút được chạm",
  dark: "trời tối",
  light_raw: "ánh sáng (số thô)",
  alarm: "có gas",
  ppm_raw: "gas (số thô)",
  on: "đang bật",
  level: "mức",
  position: "vị trí",
  color: "màu",
};

export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;
export const modeLabel = (mode: string) => MODE_BUTTONS.find((m) => m.id === mode)?.label ?? mode;

/** Câu cho điều kiện đúng/sai: [khi đúng, khi sai]. */
const BOOLEAN_PHRASES: Record<string, [string, string]> = {
  motion: ["có chuyển động", "không có chuyển động"],
  raining: ["trời mưa", "trời không mưa"],
  open: ["cửa sổ mở", "cửa sổ đóng"],
  pressed: ["nút được chạm", "nút không được chạm"],
  dark: ["trời tối", "trời sáng"],
  alarm: ["có gas", "không có gas"],
  on: ["đang bật", "đang tắt"],
};

const UNITS: Record<string, string> = { temp: "°C", humidity: "%", level: "%" };

export function describeCondition(c: Condition): string {
  switch (c.type) {
    case "time":
      return `từ ${c.from} đến ${c.to}`;
    case "mode":
      return `đang ở chế độ ${modeLabel(c.mode)}`;
    case "device": {
      const device = findDevice(c.deviceId);
      if (typeof c.value === "boolean") {
        const pair = BOOLEAN_PHRASES[c.field] ?? [`${fieldLabel(c.field)}`, `không ${fieldLabel(c.field)}`];
        const phrase = (c.op === "==") === c.value ? pair[0] : pair[1];
        return c.field === "on" && device ? `${device.label.toLowerCase()} ${phrase}` : phrase;
      }
      const sensor = device && (device.kind === "climate" || device.kind === "gas" || device.kind === "light-sensor");
      const name = sensor ? fieldLabel(c.field) : `${fieldLabel(c.field)} ${device?.label.toLowerCase() ?? c.deviceId}`;
      const value = typeof c.value === "string" ? positionLabel(c.value) : `${c.value}${UNITS[c.field] ?? ""}`;
      return `${name} ${c.op === "==" ? "là" : c.op === "!=" ? "khác" : c.op} ${value}`;
    }
  }
}

export function describeAction(a: Action): string {
  switch (a.type) {
    case "command": {
      const device = findDevice(a.deviceId);
      const text = device ? describeCommand(device, a.command) : a.deviceId;
      return a.delaySeconds ? `sau ${a.delaySeconds} giây: ${text}` : text;
    }
    case "mode":
      return `chuyển chế độ ${modeLabel(a.mode)}`;
    case "notify":
      return `báo "${a.message}"`;
  }
}

export function describeRule(rule: RuleInput): string {
  return `Nếu ${rule.conditions.map(describeCondition).join(" và ")} thì ${rule.actions.map(describeAction).join(", ")}`;
}

export const RULE_TEMPLATES: RuleInput[] = [
  {
    name: "Nóng thì bật quạt",
    enabled: true,
    conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 }],
    actions: [{ type: "command", deviceId: "living/fan", command: { on: true, level: 100 } }],
  },
  {
    name: "Đêm có người thì bật đèn nhẹ",
    enabled: true,
    conditions: [
      { type: "time", from: "22:00", to: "06:00" },
      { type: "device", deviceId: "living/motion", field: "motion", op: "==", value: true },
    ],
    actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: true, level: 20 } }],
  },
  {
    name: "Chuyển động thì đèn màu đỏ",
    enabled: true,
    conditions: [{ type: "device", deviceId: "living/motion", field: "motion", op: "==", value: true }],
    actions: [{ type: "command", deviceId: "living/mood-light", command: { on: true, color: "#FF0000", level: 100 } }],
  },
  {
    name: "Mưa khi vắng nhà thì báo",
    enabled: true,
    conditions: [
      { type: "mode", mode: "away" },
      { type: "device", deviceId: "balcony/rain", field: "raining", op: "==", value: true },
    ],
    actions: [{ type: "notify", message: "Trời đang mưa, giàn phơi đã tự thu vào", severity: "info" }],
  },
];
