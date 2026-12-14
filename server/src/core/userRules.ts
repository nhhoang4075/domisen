// Luật do người dùng tạo: "Nếu <mọi điều kiện đúng> thì <làm các việc>". Thuần: kiểm tra và đánh giá, không gửi.
// Mô tả: docs/server.md, mục "Luật người dùng tạo".

import { checkCommand, type Command } from "./commands.ts";
import { findDevice, type DeviceKind } from "./devices.ts";
import { isMode, type Mode } from "./modes.ts";
import type { Severity } from "./types.ts";

export type Op = ">" | ">=" | "<" | "<=" | "==" | "!=";
const OPS: readonly Op[] = [">", ">=", "<", "<=", "==", "!="];

export type Condition =
  | { type: "device"; deviceId: string; field: string; op: Op; value: number | boolean | string }
  /** Đúng khi giờ hiện tại (giờ máy chạy server) trong [from, to). `to` nhỏ hơn `from` nghĩa là qua nửa đêm. */
  | { type: "time"; from: string; to: string }
  | { type: "mode"; mode: Mode };

export type Action =
  | { type: "command"; deviceId: string; command: Command; delaySeconds?: number }
  | { type: "mode"; mode: Mode }
  | { type: "notify"; message: string; severity: Severity };

export interface RuleInput {
  name: string;
  enabled: boolean;
  conditions: Condition[];
  actions: Action[];
}

export interface UserRule extends RuleInput {
  id: number;
  createdAt: string;
}

type FieldType = "number" | "boolean" | "string";

/** Trường đọc được trong state của từng loại thiết bị (theo docs/mqtt-topics.md), để đặt điều kiện. */
const KIND_FIELDS: Record<DeviceKind, Record<string, FieldType>> = {
  dimmer: { on: "boolean", level: "number" },
  switch: { on: "boolean" },
  position: { position: "string" },
  "color-light": { on: "boolean", level: "number", color: "string" },
  display: {},
  climate: { temp: "number", humidity: "number" },
  binary: {},
  gas: { ppm_raw: "number", alarm: "boolean" },
  "light-sensor": { light_raw: "number", dark: "boolean" },
  // Quẹt thẻ là sự kiện, không phải trạng thái; thẻ đã xử lý ở chế độ "Về nhà".
  "card-reader": {},
};

/** Các trường dùng được trong điều kiện của một thiết bị. */
export function ruleFields(deviceId: string): Record<string, FieldType> {
  const device = findDevice(deviceId);
  if (!device) return {};
  if (device.kind === "binary" && device.field) return { [device.field]: "boolean" };
  return KIND_FIELDS[device.kind];
}

export const LIMITS = { conditions: 5, actions: 5, nameChars: 60, messageChars: 120, delaySeconds: 24 * 60 * 60 };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export type RuleCheck = { ok: true; rule: RuleInput } | { ok: false; error: string };

/** Kiểm tra luật từ web. Trả luật đã làm sạch (lệnh chỉ giữ trường board hiểu). */
export function checkRule(body: unknown): RuleCheck {
  if (!isObject(body)) return { ok: false, error: "luật phải là một đối tượng JSON" };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 1 || name.length > LIMITS.nameChars) return { ok: false, error: `tên luật phải từ 1 đến ${LIMITS.nameChars} ký tự` };
  const enabled = body.enabled === undefined ? true : body.enabled;
  if (typeof enabled !== "boolean") return { ok: false, error: "enabled phải là true hoặc false" };

  if (!Array.isArray(body.conditions) || body.conditions.length < 1 || body.conditions.length > LIMITS.conditions) {
    return { ok: false, error: `cần từ 1 đến ${LIMITS.conditions} điều kiện` };
  }
  if (!Array.isArray(body.actions) || body.actions.length < 1 || body.actions.length > LIMITS.actions) {
    return { ok: false, error: `cần từ 1 đến ${LIMITS.actions} việc` };
  }

  const conditions: Condition[] = [];
  for (const [i, raw] of body.conditions.entries()) {
    const r = checkCondition(raw);
    if (typeof r === "string") return { ok: false, error: `điều kiện ${i + 1}: ${r}` };
    conditions.push(r);
  }
  const actions: Action[] = [];
  for (const [i, raw] of body.actions.entries()) {
    const r = checkAction(raw);
    if (typeof r === "string") return { ok: false, error: `việc ${i + 1}: ${r}` };
    actions.push(r);
  }
  if (!conditions.some((c) => c.type !== "mode")) {
    return { ok: false, error: "cần ít nhất một điều kiện thiết bị hoặc giờ (chế độ dùng để lọc thêm)" };
  }
  return { ok: true, rule: { name, enabled, conditions, actions } };
}

function checkCondition(raw: unknown): Condition | string {
  if (!isObject(raw)) return "phải là một đối tượng JSON";
  switch (raw.type) {
    case "device": {
      const deviceId = String(raw.deviceId ?? "");
      if (!findDevice(deviceId)) return `không có thiết bị ${deviceId}`;
      const fields = ruleFields(deviceId);
      const names = Object.keys(fields);
      if (names.length === 0) return `${deviceId} không dùng làm điều kiện được`;
      const field = String(raw.field ?? "");
      const type = fields[field];
      if (!type) return `${deviceId} không có trường ${field} (có: ${names.join(", ")})`;
      if (!OPS.includes(raw.op as Op)) return `op phải là một trong: ${OPS.join(" ")}`;
      const op = raw.op as Op;
      if (typeof raw.value !== type || (type === "number" && !Number.isFinite(raw.value))) return `value của ${field} phải là ${type}`;
      if (type !== "number" && op !== "==" && op !== "!=") return `${field} chỉ so sánh được bằng == hoặc !=`;
      return { type: "device", deviceId, field, op, value: raw.value as number | boolean | string };
    }
    case "time": {
      if (typeof raw.from !== "string" || !TIME.test(raw.from) || typeof raw.to !== "string" || !TIME.test(raw.to)) {
        return "from và to phải có dạng HH:MM, ví dụ 22:00";
      }
      if (raw.from === raw.to) return "from và to phải khác nhau";
      return { type: "time", from: raw.from, to: raw.to };
    }
    case "mode":
      if (!isMode(raw.mode)) return "mode phải là home, sleep, guest hoặc away";
      return { type: "mode", mode: raw.mode };
    default:
      return "type phải là device, time hoặc mode";
  }
}

function checkAction(raw: unknown): Action | string {
  if (!isObject(raw)) return "phải là một đối tượng JSON";
  switch (raw.type) {
    case "command": {
      const deviceId = String(raw.deviceId ?? "");
      const checked = checkCommand(deviceId, raw.command);
      if (!checked.ok) return checked.error;
      const delay = raw.delaySeconds ?? 0;
      if (typeof delay !== "number" || !Number.isInteger(delay) || delay < 0 || delay > LIMITS.delaySeconds) {
        return `delaySeconds phải là số nguyên từ 0 đến ${LIMITS.delaySeconds}`;
      }
      return delay > 0 ? { type: "command", deviceId, command: checked.command, delaySeconds: delay } : { type: "command", deviceId, command: checked.command };
    }
    case "mode":
      if (!isMode(raw.mode)) return "mode phải là home, sleep, guest hoặc away";
      return { type: "mode", mode: raw.mode };
    case "notify": {
      const message = typeof raw.message === "string" ? raw.message.trim() : "";
      if (message.length < 1 || message.length > LIMITS.messageChars) return `message phải từ 1 đến ${LIMITS.messageChars} ký tự`;
      const severity = raw.severity ?? "info";
      if (severity !== "info" && severity !== "warning" && severity !== "alarm") return "severity phải là info, warning hoặc alarm";
      return { type: "notify", message, severity };
    }
    default:
      return "type phải là command, mode hoặc notify";
  }
}

export interface RuleContext {
  device(id: string): Record<string, unknown> | undefined;
  mode: string;
  /** Số phút từ nửa đêm theo giờ máy chạy server. */
  minuteOfDay: number;
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function conditionHolds(c: Condition, ctx: RuleContext): boolean {
  switch (c.type) {
    case "mode":
      return ctx.mode === c.mode;
    case "time": {
      const from = toMinutes(c.from);
      const to = toMinutes(c.to);
      const now = ctx.minuteOfDay;
      return from < to ? now >= from && now < to : now >= from || now < to;
    }
    case "device": {
      const actual = ctx.device(c.deviceId)?.[c.field];
      // Chưa có số đo, hoặc cảm biến lỗi (null): coi như điều kiện sai.
      if (actual === undefined || actual === null || typeof actual !== typeof c.value) return false;
      switch (c.op) {
        case "==":
          return actual === c.value;
        case "!=":
          return actual !== c.value;
        case ">":
          return (actual as number) > (c.value as number);
        case ">=":
          return (actual as number) >= (c.value as number);
        case "<":
          return (actual as number) < (c.value as number);
        case "<=":
          return (actual as number) <= (c.value as number);
      }
    }
  }
}

/** Mọi điều kiện đều đúng. */
export function ruleHolds(rule: RuleInput, ctx: RuleContext): boolean {
  return rule.conditions.every((c) => conditionHolds(c, ctx));
}
