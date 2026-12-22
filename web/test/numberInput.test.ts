import { describe, expect, test } from "bun:test";
import { parseNumberText, settled, typed } from "../src/numberInput.ts";

describe("ô nhập số", () => {
  test("đọc chữ đang gõ", () => {
    expect(parseNumberText("")).toEqual({ kind: "empty" });
    expect(parseNumberText("  ")).toEqual({ kind: "empty" });
    expect(parseNumberText("28.5")).toEqual({ kind: "number", value: 28.5 });
    expect(parseNumberText("-")).toEqual({ kind: "invalid" });
    expect(parseNumberText("1e")).toEqual({ kind: "invalid" });
  });

  test("xóa hết để gõ lại: không báo gì lên trên, không ép về số cũ", () => {
    expect(typed("", { min: 0, max: 60 })).toEqual({ commit: false });
  });

  test("ô cho phép trống thì xóa hết là báo undefined", () => {
    expect(typed("", { allowEmpty: true })).toEqual({ commit: true, value: undefined });
  });

  test("gõ số hợp lệ thì báo ngay, số ngoài khoảng thì chờ", () => {
    expect(typed("2", { min: 0, max: 100 })).toEqual({ commit: true, value: 2 });
    expect(typed("29", { min: 0, max: 100 })).toEqual({ commit: true, value: 29 });
    expect(typed("150", { min: 0, max: 100 })).toEqual({ commit: false });
    expect(typed("0", { min: 1, max: 100 })).toEqual({ commit: false });
    expect(typed("-", { min: 0 })).toEqual({ commit: false });
  });

  test("gõ 150 trong ô tối đa 100: '15' đã báo, '150' chờ rồi kẹp về 100 khi rời ô", () => {
    const rules = { min: 1, max: 100 };
    expect(typed("15", rules)).toEqual({ commit: true, value: 15 });
    expect(typed("150", rules)).toEqual({ commit: false });
    expect(settled("150", 15, rules)).toEqual({ text: "100", commit: { value: 100 } });
  });

  test("rời ô khi còn trống mà không cho trống: về giá trị hợp lệ gần nhất", () => {
    expect(settled("", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
    expect(settled("-", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
  });

  test("rời ô khi trống và cho phép trống: giữ trống", () => {
    expect(settled("", 5, { allowEmpty: true })).toEqual({ text: "", commit: { value: undefined } });
  });

  test("rời ô với số hợp lệ không đổi thì không báo lại", () => {
    expect(settled("29", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
    expect(settled("0", 5, { min: 1, max: 100 })).toEqual({ text: "1", commit: { value: 1 } });
  });
});
