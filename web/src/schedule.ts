import { findDevice, DEVICES, isReadOnly } from "./shared.ts";
import type { Action, Condition, RuleInput } from "../../server/src/core/userRules.ts";

export interface ScheduleChoice {
  label: string;
  command: Record<string, unknown>;
}

export const SCHEDULABLE = DEVICES.filter((d) => !isReadOnly(d.kind) && d.id !== "house/alarm" && (d.kind === "dimmer" || d.kind === "switch" || d.id === "entrance/door"));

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

export function plusOneMinute(time: string): string {
  const m = TIME.exec(time);
  if (!m) throw new Error(`giờ không hợp lệ: ${time}`);
  const total = (Number(m[1]) * 60 + Number(m[2]) + 1) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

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

export function asSchedule(rule: Pick<RuleInput, "conditions" | "actions">): { time: string; action: CommandAction } | undefined {
  const [condition] = rule.conditions;
  const [action] = rule.actions;
  if (rule.conditions.length !== 1 || rule.actions.length !== 1) return undefined;
  if (condition?.type !== "time" || action?.type !== "command" || action.delaySeconds) return undefined;
  if (!isTime(condition.from) || !isTime(condition.to) || plusOneMinute(condition.from) !== condition.to) return undefined;
  return { time: (condition as TimeCondition).from, action };
}

export interface ScheduleDraft {
  time: string;
  deviceId: string;
  choiceIndex: number;
  level: number;
}

export const DEFAULT_DRAFT: ScheduleDraft = { time: "22:00", deviceId: SCHEDULABLE[0]!.id, choiceIndex: 0, level: 100 };

export function scheduleDraft(rule: Pick<RuleInput, "conditions" | "actions">): ScheduleDraft | undefined {
  const schedule = asSchedule(rule);
  if (!schedule) return undefined;
  const { deviceId, command } = schedule.action;
  if (!SCHEDULABLE.some((d) => d.id === deviceId)) return undefined;
  const level = typeof command.level === "number" ? command.level : 100;
  const wanted = JSON.stringify(Object.entries(command).sort());
  const choiceIndex = scheduleChoices(deviceId, level).findIndex((c) => JSON.stringify(Object.entries(c.command).sort()) === wanted);
  return choiceIndex < 0 ? undefined : { time: schedule.time, deviceId, choiceIndex, level };
}

export function draftRule(draft: ScheduleDraft, base?: RuleInput): RuleInput | undefined {
  if (!isTime(draft.time)) return undefined;
  const choice = scheduleChoices(draft.deviceId, draft.level)[draft.choiceIndex];
  if (!choice) return undefined;
  const rule = scheduleRule(draft.time, draft.deviceId, choice);
  if (!base) return rule;
  const old = scheduleDraft(base);
  const autoName = old && scheduleRule(old.time, old.deviceId, scheduleChoices(old.deviceId, old.level)[old.choiceIndex]!).name;
  return { ...rule, enabled: base.enabled, name: base.name === autoName ? rule.name : base.name };
}

export function describeSchedule(schedule: { time: string; action: CommandAction }): string {
  const { time, action } = schedule;
  const device = findDevice(action.deviceId);
  const choice = scheduleChoices(action.deviceId, typeof action.command.level === "number" ? action.command.level : 100).find(
    (c) => JSON.stringify(c.command) === JSON.stringify(action.command),
  );
  return `Mỗi ngày lúc ${time}: ${(choice?.label ?? "gửi lệnh").toLowerCase()} ${device?.label.toLowerCase() ?? action.deviceId}`;
}
