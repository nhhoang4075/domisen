import { describe, expect, test } from "bun:test";
import { checkCommand } from "../src/core/commands.ts";

const ok = (id: string, body: unknown) => {
  const r = checkCommand(id, body);
  if (!r.ok) throw new Error(`mong đợi hợp lệ: ${r.error}`);
  return r.command;
};
const err = (id: string, body: unknown) => {
  const r = checkCommand(id, body);
  if (r.ok) throw new Error("mong đợi lỗi");
  return r.error;
};

describe("dimmable light and fan", () => {
  test("accepts on, level or both", () => {
    expect(ok("living/ceiling-light", { on: true })).toEqual({ on: true });
    expect(ok("living/ceiling-light", { level: 40 })).toEqual({ level: 40 });
    expect(ok("bedroom/night-light", { on: true, level: 80 })).toEqual({ on: true, level: 80 });
    expect(ok("living/fan", { level: 0 })).toEqual({ level: 0 });
    expect(ok("living/fan", { level: 100 })).toEqual({ level: 100 });
  });
  test("drops unknown fields", () => {
    expect(ok("living/fan", { on: false, foo: 1 })).toEqual({ on: false });
  });
  test("level outside 0..100 or not an integer is an error", () => {
    expect(err("living/ceiling-light", { level: 101 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: -1 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: 40.5 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: "40" })).toBe("level phải là số nguyên từ 0 đến 100");
  });
  test("missing both on and level is an error", () => {
    expect(err("living/ceiling-light", {})).toBe("lệnh cần on hoặc level");
    expect(err("living/ceiling-light", { on: "yes" })).toBe("on phải là true hoặc false");
  });
});

describe("on/off devices", () => {
  test("accepts only on true/false", () => {
    expect(ok("kitchen/exhaust-fan", { on: true })).toEqual({ on: true });
    expect(ok("house/alarm", { on: false })).toEqual({ on: false });
    expect(err("house/alarm", { level: 50 })).toBe("on phải là true hoặc false");
  });
});

describe("door and clothesline servos", () => {
  test("accepts only listed position names", () => {
    expect(ok("entrance/door", { position: "open" })).toEqual({ position: "open" });
    expect(ok("entrance/door", { position: "closed" })).toEqual({ position: "closed" });
    expect(err("entrance/door", { position: "in" })).toBe("position phải là một trong: closed, open");
    expect(ok("balcony/clothesline", { position: "in" })).toEqual({ position: "in" });
    expect(err("balcony/clothesline", { position: "open" })).toBe("position phải là một trong: in, out");
  });
});

describe("OLED display", () => {
  test("at most 4 lines of 16 characters (characters, not bytes)", () => {
    expect(ok("entrance/display", { text: "Chào mừng\nvề nhà" })).toEqual({ text: "Chào mừng\nvề nhà" });
    expect(ok("entrance/display", { text: "Đường Hồ Chí Min" })).toEqual({ text: "Đường Hồ Chí Min" });
    expect(err("entrance/display", { text: "a\nb\nc\nd\ne" })).toBe("tối đa 4 dòng");
    expect(err("entrance/display", { text: "12345678901234567" })).toBe("mỗi dòng tối đa 16 ký tự");
  });
  test("normalizes decomposed text to NFC", () => {
    const decomposed = "Chào".normalize("NFD");
    expect(ok("entrance/display", { text: decomposed })).toEqual({ text: "Chào" });
  });
});

describe("sensors and unknown devices", () => {
  test("sensors are read-only", () => {
    for (const id of ["living/climate", "kitchen/gas", "living/light-sensor", "entrance/card-reader", "bedroom/window"]) {
      expect(err(id, { on: true })).toBe("cảm biến chỉ đọc, không nhận lệnh");
    }
  });
  test("device not in the list", () => {
    expect(err("garage/door", { on: true })).toBe("không có thiết bị garage/door");
  });
  test("command that is not an object", () => {
    expect(err("living/fan", [1])).toBe("lệnh phải là một đối tượng JSON");
    expect(err("living/fan", "on")).toBe("lệnh phải là một đối tượng JSON");
  });
});
