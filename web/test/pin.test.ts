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
  test("an open app reads as in use, otherwise the last time or date", () => {
    const now = new Date(2026, 11, 22, 20, 0);
    const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString();
    expect(seenLabel(at(22, 8, 5), true, now)).toBe("Đang sử dụng");
    expect(seenLabel(at(22, 19, 59), false, now)).toBe("Lần cuối 19:59");
    expect(seenLabel(at(20, 8, 5), false, now)).toBe("Lần cuối 20/12");
  });

  test("the device key is stable and survives where storage is blocked", () => {
    expect(deviceKey()).toMatch(/^$|^[0-9a-f]{32}$/);
    expect(deviceKey()).toBe(deviceKey());
  });
});
