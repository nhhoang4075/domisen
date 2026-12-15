// Giá trị lấy từ docs/mqtt-topics.md, không lấy từ code.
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

describe("đèn chỉnh độ sáng và quạt", () => {
  test("nhận on, level, hoặc cả hai", () => {
    expect(ok("living/ceiling-light", { on: true })).toEqual({ on: true });
    expect(ok("living/ceiling-light", { level: 40 })).toEqual({ level: 40 });
    expect(ok("bedroom/night-light", { on: true, level: 80 })).toEqual({ on: true, level: 80 });
    expect(ok("living/fan", { level: 0 })).toEqual({ level: 0 });
    expect(ok("living/fan", { level: 100 })).toEqual({ level: 100 });
  });
  test("bỏ trường lạ", () => {
    expect(ok("living/fan", { on: false, foo: 1 })).toEqual({ on: false });
  });
  test("level ngoài 0..100 hoặc không nguyên là lỗi", () => {
    expect(err("living/ceiling-light", { level: 101 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: -1 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: 40.5 })).toBe("level phải là số nguyên từ 0 đến 100");
    expect(err("living/ceiling-light", { level: "40" })).toBe("level phải là số nguyên từ 0 đến 100");
  });
  test("thiếu cả on và level là lỗi", () => {
    expect(err("living/ceiling-light", {})).toBe("lệnh cần on hoặc level");
    expect(err("living/ceiling-light", { on: "yes" })).toBe("on phải là true hoặc false");
  });
});

describe("thiết bị bật tắt", () => {
  test("chỉ nhận on true/false", () => {
    expect(ok("kitchen/exhaust-fan", { on: true })).toEqual({ on: true });
    expect(ok("house/alarm", { on: false })).toEqual({ on: false });
    expect(err("house/alarm", { level: 50 })).toBe("on phải là true hoặc false");
  });
});

describe("servo hai vị trí", () => {
  test("chỉ nhận tên vị trí trong bảng", () => {
    expect(ok("entrance/door", { position: "open" })).toEqual({ position: "open" });
    expect(ok("living/curtain", { position: "closed" })).toEqual({ position: "closed" });
    expect(ok("balcony/clothesline", { position: "in" })).toEqual({ position: "in" });
    expect(err("balcony/clothesline", { position: "open" })).toBe("position phải là một trong: in, out");
  });
});

describe("đèn màu WS2812", () => {
  test("màu #RRGGBB, trả về chữ hoa", () => {
    expect(ok("living/mood-light", { color: "#ff00aa" })).toEqual({ color: "#FF00AA" });
    expect(ok("living/mood-light", { on: true, color: "#FFB46B", level: 40 })).toEqual({ on: true, color: "#FFB46B", level: 40 });
    expect(err("living/mood-light", { color: "red" })).toBe("color phải có dạng #RRGGBB");
    expect(err("living/mood-light", {})).toBe("lệnh cần on, color hoặc level");
  });
});

describe("màn hình OLED", () => {
  test("tối đa 4 dòng, mỗi dòng 16 ký tự (đếm ký tự, không đếm byte)", () => {
    expect(ok("entrance/display", { text: "Chào mừng\nvề nhà" })).toEqual({ text: "Chào mừng\nvề nhà" });
    expect(ok("entrance/display", { text: "Đường Hồ Chí Min" })).toEqual({ text: "Đường Hồ Chí Min" });
    expect(err("entrance/display", { text: "a\nb\nc\nd\ne" })).toBe("tối đa 4 dòng");
    expect(err("entrance/display", { text: "12345678901234567" })).toBe("mỗi dòng tối đa 16 ký tự");
  });
  test("chuẩn hóa chữ tổ hợp thành dựng sẵn (NFC)", () => {
    const decomposed = "Chào".normalize("NFD");
    expect(ok("entrance/display", { text: decomposed })).toEqual({ text: "Chào" });
  });
});

describe("cảm biến và thiết bị lạ", () => {
  test("cảm biến chỉ đọc", () => {
    for (const id of ["living/climate", "living/motion", "kitchen/gas", "living/light-sensor", "entrance/card-reader", "bedroom/window"]) {
      expect(err(id, { on: true })).toBe("cảm biến chỉ đọc, không nhận lệnh");
    }
  });
  test("thiết bị không có trong danh sách", () => {
    expect(err("garage/door", { on: true })).toBe("không có thiết bị garage/door");
  });
  test("lệnh không phải đối tượng", () => {
    expect(err("living/fan", [1])).toBe("lệnh phải là một đối tượng JSON");
    expect(err("living/fan", "on")).toBe("lệnh phải là một đối tượng JSON");
  });
});
