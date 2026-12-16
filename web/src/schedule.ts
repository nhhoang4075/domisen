// Hẹn giờ: "mỗi ngày lúc 22:00 tắt đèn trần". Không có bảng hay API riêng, hẹn giờ là một luật người dùng
// có đúng một điều kiện khung giờ dài 1 phút và một việc gửi lệnh (docs/server.md, "Luật người dùng tạo").
// Luật chạy khi khung giờ vừa đến, nên mỗi ngày chạy một lần. Thuần, có test.

import { findDevice, DEVICES, isReadOnly } from "./shared.ts";
import type { Action, Condition, RuleInput } from "../../server/src/core/userRules.ts";

export interface ScheduleChoice {
  label: string;
  command: Record<string, unknown>;
}

/** Thiết bị cho phép hẹn giờ. Không hẹn giờ còi báo động; cửa chính chỉ cho hẹn đóng, mở cửa phải do người ra lệnh. */
export const SCHEDULABLE = DEVICES.filter((d) => !isReadOnly(d.kind) && d.id !== "house/alarm" && (d.kind === "dimmer" || d.kind === "switch" || d.id === "entrance/door"));

/** Các việc hẹn giờ được cho một thiết bị. `level` chỉ dùng cho thiết bị chỉnh được mức. */
export function scheduleChoices(deviceId: string, level = 100): ScheduleChoice[] {
  const device = findDevice(deviceId);
  if (!device) return [];
  if (device.id === "entrance/door") return [{ label: "Đóng", command: { position: "closed" } }];
  if (device.kind === "dimmer") {
    return [
      { label: level >= 100 ? "Bật" : `Bật ${level}%`, command: { on: true, level } },
      { label: "Tắt", command: { on: false } },
    ];
  }
  if (device.kind === "switch") return [{ label: "Bật", command: { on: true } }, { label: "Tắt", command: { on: false } }];
  return [];
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const isTime = (value: string) => TIME.test(value);

/** Thêm một phút vào "HH:MM", quá nửa đêm thì quay về 00:xx. */
export function plusOneMinute(time: string): string {
  const m = TIME.exec(time);
  if (!m) throw new Error(`giờ không hợp lệ: ${time}`);
  const total = (Number(m[1]) * 60 + Number(m[2]) + 1) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Luật hẹn giờ cho một thiết bị: đến `time` thì gửi `choice` xuống thiết bị. */
export function scheduleRule(time: string, deviceId: string, choice: ScheduleChoice): RuleInput {
  const device = findDevice(deviceId);
  if (!device) throw new Error(`không có thiết bị ${deviceId}`);
  return {
    name: `Hẹn giờ ${time}: ${choice.label.toLowerCase()} ${device.label.toLowerCase()}`,
    enabled: true,
    conditions: [{ type: "time", from: time, to: plusOneMinute(time) }],
    actions: [{ type: "command", deviceId, command: choice.command }],
  };
}

type TimeCondition = Extract<Condition, { type: "time" }>;
type CommandAction = Extract<Action, { type: "command" }>;

/** Luật có dạng hẹn giờ (do form này tạo) thì trả về giờ và việc, không thì undefined. */
export function asSchedule(rule: Pick<RuleInput, "conditions" | "actions">): { time: string; action: CommandAction } | undefined {
  const [condition] = rule.conditions;
  const [action] = rule.actions;
  if (rule.conditions.length !== 1 || rule.actions.length !== 1) return undefined;
  if (condition?.type !== "time" || action?.type !== "command" || action.delaySeconds) return undefined;
  if (!isTime(condition.from) || !isTime(condition.to) || plusOneMinute(condition.from) !== condition.to) return undefined;
  return { time: (condition as TimeCondition).from, action };
}

/** "Mỗi ngày lúc 22:00: tắt đèn trần". */
export function describeSchedule(schedule: { time: string; action: CommandAction }): string {
  const { time, action } = schedule;
  const device = findDevice(action.deviceId);
  const choice = scheduleChoices(action.deviceId, typeof action.command.level === "number" ? action.command.level : 100).find(
    (c) => JSON.stringify(c.command) === JSON.stringify(action.command),
  );
  return `Mỗi ngày lúc ${time}: ${(choice?.label ?? "gửi lệnh").toLowerCase()} ${device?.label.toLowerCase() ?? action.deviceId}`;
}
