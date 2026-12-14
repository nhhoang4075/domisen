// Kiểm tra lệnh trước khi gửi xuống board. Luật lấy từ docs/mqtt-topics.md, mục của từng loại thiết bị.
// Board vẫn tự kiểm tra lại (board là nơi quyết định cuối), server chỉ chặn sớm để web báo lỗi ngay.
// Lệnh hợp lệ chỉ giữ lại các trường board hiểu, trường lạ bị bỏ.

import { findDevice, isReadOnly, type DeviceInfo } from "./devices.ts";

export type Command = Record<string, unknown>;
export type CheckResult = { ok: true; command: Command } | { ok: false; error: string };

const MAX_LINES = 4;
const MAX_LINE_CHARS = 16;
const COLOR = /^#[0-9A-Fa-f]{6}$/;

const fail = (error: string): CheckResult => ({ ok: false, error });

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkOn(body: Record<string, unknown>): string | null {
  if ("on" in body && typeof body.on !== "boolean") return "on phải là true hoặc false";
  return null;
}

function checkLevel(body: Record<string, unknown>): string | null {
  if (!("level" in body)) return null;
  const v = body.level;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) {
    return "level phải là số nguyên từ 0 đến 100";
  }
  return null;
}

/** Kiểm tra lệnh `body` cho thiết bị `deviceId`. */
export function checkCommand(deviceId: string, body: unknown): CheckResult {
  const device = findDevice(deviceId);
  if (!device) return fail(`không có thiết bị ${deviceId}`);
  return checkCommandFor(device, body);
}

export function checkCommandFor(device: DeviceInfo, body: unknown): CheckResult {
  if (isReadOnly(device.kind)) return fail("cảm biến chỉ đọc, không nhận lệnh");
  if (!isObject(body)) return fail("lệnh phải là một đối tượng JSON");

  switch (device.kind) {
    case "dimmer": {
      const err = checkOn(body) ?? checkLevel(body);
      if (err) return fail(err);
      if (!("on" in body) && !("level" in body)) return fail("lệnh cần on hoặc level");
      return { ok: true, command: pick(body, ["on", "level"]) };
    }
    case "switch": {
      if (typeof body.on !== "boolean") return fail("on phải là true hoặc false");
      return { ok: true, command: { on: body.on } };
    }
    case "position": {
      const positions = device.positions ?? [];
      if (typeof body.position !== "string" || !positions.includes(body.position)) {
        return fail(`position phải là một trong: ${positions.join(", ")}`);
      }
      return { ok: true, command: { position: body.position } };
    }
    case "color-light": {
      const err = checkOn(body) ?? checkLevel(body);
      if (err) return fail(err);
      if ("color" in body && (typeof body.color !== "string" || !COLOR.test(body.color))) {
        return fail("color phải có dạng #RRGGBB");
      }
      if (!("on" in body) && !("level" in body) && !("color" in body)) {
        return fail("lệnh cần on, color hoặc level");
      }
      const command = pick(body, ["on", "color", "level"]);
      if (typeof command.color === "string") command.color = command.color.toUpperCase();
      return { ok: true, command };
    }
    case "display": {
      if (typeof body.text !== "string") return fail("text phải là chuỗi");
      // Board chỉ nhận chữ có dấu dạng dựng sẵn (NFC). Gõ trên máy Mac hay ra dạng tổ hợp, nên chuẩn hóa ở đây.
      const text = body.text.normalize("NFC");
      const lines = text.split("\n");
      if (lines.length > MAX_LINES) return fail(`tối đa ${MAX_LINES} dòng`);
      if (lines.some((line) => [...line].length > MAX_LINE_CHARS)) {
        return fail(`mỗi dòng tối đa ${MAX_LINE_CHARS} ký tự`);
      }
      return { ok: true, command: { text } };
    }
    default:
      return fail("cảm biến chỉ đọc, không nhận lệnh");
  }
}

function pick(body: Record<string, unknown>, keys: string[]): Command {
  const out: Command = {};
  for (const k of keys) if (k in body) out[k] = body[k];
  return out;
}
