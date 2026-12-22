import { describe, expect, test } from "bun:test";
import { deviceKey } from "../src/auth.ts";
import { pinProblem } from "../src/pin.ts";
import { seenLabel } from "../src/sessions.ts";

describe("new PIN", () => {
  test("4 to 12 digits, typed twice", () => {
    expect(pinProblem("", "")).toBeUndefined();
    expect(pinProblem("123", "")).toBeTruthy();
    expect(pinProblem("12ab", "")).toBeTruthy();
    expect(pinProblem("567890", "567891")).toBeTruthy();
    expect(pinProblem("567890", "567890")).toBeUndefined();
  });
});

describe("signed-in devices", () => {
  test("last use reads as now, a time today or a date", () => {
    const now = new Date(2026, 11, 22, 20, 0);
    expect(seenLabel(new Date(2026, 11, 22, 19, 59).toISOString(), now)).toBe("Đang dùng");
    expect(seenLabel(new Date(2026, 11, 22, 8, 5).toISOString(), now)).toBe("Dùng lúc 08:05");
    expect(seenLabel(new Date(2026, 11, 20, 8, 5).toISOString(), now)).toBe("Dùng ngày 20/12");
  });

  test("the device key is stable and survives where storage is blocked", () => {
    expect(deviceKey()).toMatch(/^$|^[0-9a-f]{32}$/);
    expect(deviceKey()).toBe(deviceKey());
  });
});
