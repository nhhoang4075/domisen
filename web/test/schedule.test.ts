import { describe, expect, test } from "bun:test";
import { checkCommand } from "../src/shared.ts";
import { asSchedule, describeSchedule, isTime, plusOneMinute, SCHEDULABLE, scheduleChoices, scheduleRule } from "../src/schedule.ts";
import { checkRule } from "../../server/src/core/userRules.ts";

describe("plusOneMinute", () => {
  test("cộng một phút, qua giờ và qua nửa đêm", () => {
    expect(plusOneMinute("22:00")).toBe("22:01");
    expect(plusOneMinute("22:59")).toBe("23:00");
    expect(plusOneMinute("23:59")).toBe("00:00");
    expect(() => plusOneMinute("25:00")).toThrow();
  });
  test("isTime", () => {
    expect(isTime("06:30")).toBe(true);
    expect(isTime("6:30")).toBe(false);
    expect(isTime("24:00")).toBe(false);
  });
});

describe("thiết bị và việc hẹn giờ được", () => {
  test("không có còi báo động, cảm biến; cửa chính chỉ đóng", () => {
    const ids = SCHEDULABLE.map((d) => d.id);
    expect(ids).not.toContain("house/alarm");
    expect(ids).not.toContain("living/climate");
    expect(ids).toContain("living/ceiling-light");
    expect(scheduleChoices("entrance/door").map((c) => c.label)).toEqual(["Đóng"]);
    expect(scheduleChoices("living/fan", 60).map((c) => c.label)).toEqual(["Bật 60%", "Tắt"]);
  });

  test("mọi lệnh hẹn giờ đều qua được bước kiểm tra lệnh của server", () => {
    for (const d of SCHEDULABLE) {
      for (const c of scheduleChoices(d.id)) expect(checkCommand(d.id, c.command).ok).toBe(true);
    }
  });
});

describe("scheduleRule", () => {
  test("tạo luật khung giờ 1 phút gửi lệnh, và luật qua được kiểm tra của server", () => {
    const rule = scheduleRule("22:00", "living/ceiling-light", { label: "Tắt", command: { on: false } });
    expect(rule.name).toBe("Hẹn giờ 22:00: tắt đèn trần");
    expect(rule.conditions).toEqual([{ type: "time", from: "22:00", to: "22:01" }]);
    expect(rule.actions).toEqual([{ type: "command", deviceId: "living/ceiling-light", command: { on: false } }]);
    expect(checkRule(rule).ok).toBe(true);
  });

  test("hẹn lúc 23:59 thì khung giờ qua nửa đêm vẫn hợp lệ", () => {
    const rule = scheduleRule("23:59", "living/fan", { label: "Tắt", command: { on: false } });
    expect(rule.conditions).toEqual([{ type: "time", from: "23:59", to: "00:00" }]);
    expect(checkRule(rule).ok).toBe(true);
  });
});

describe("nhận ra luật hẹn giờ", () => {
  const rule = scheduleRule("06:30", "living/fan", { label: "Bật", command: { on: true, level: 100 } });
  test("luật do form tạo được nhận ra và mô tả gọn", () => {
    const schedule = asSchedule(rule)!;
    expect(schedule.time).toBe("06:30");
    expect(describeSchedule(schedule)).toBe("Mỗi ngày lúc 06:30: bật quạt phòng khách");
  });
  test("luật khác (khung giờ dài, nhiều điều kiện, có hẹn trễ) không bị nhận nhầm", () => {
    expect(asSchedule({ ...rule, conditions: [{ type: "time", from: "22:00", to: "06:00" }] })).toBeUndefined();
    expect(asSchedule({ ...rule, conditions: [...rule.conditions, { type: "mode", mode: "away" }] })).toBeUndefined();
    expect(asSchedule({ ...rule, actions: [{ type: "command", deviceId: "living/fan", command: { on: true }, delaySeconds: 30 }] })).toBeUndefined();
    expect(asSchedule({ ...rule, actions: [{ type: "notify", message: "x", severity: "info" }] })).toBeUndefined();
  });
});
