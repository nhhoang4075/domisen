import { describe, expect, test } from "bun:test";
import { parseNumberText, settled, typed } from "../src/numberInput.ts";

describe("number field", () => {
  test("parses the text being typed", () => {
    expect(parseNumberText("")).toEqual({ kind: "empty" });
    expect(parseNumberText("  ")).toEqual({ kind: "empty" });
    expect(parseNumberText("28.5")).toEqual({ kind: "number", value: 28.5 });
    expect(parseNumberText("-")).toEqual({ kind: "invalid" });
    expect(parseNumberText("1e")).toEqual({ kind: "invalid" });
  });

  test("clearing to retype reports nothing and keeps no old value", () => {
    expect(typed("", { min: 0, max: 60 })).toEqual({ commit: false });
  });

  test("an optional field reports undefined when cleared", () => {
    expect(typed("", { allowEmpty: true })).toEqual({ commit: true, value: undefined });
  });

  test("reports valid numbers at once, waits on out of range ones", () => {
    expect(typed("2", { min: 0, max: 100 })).toEqual({ commit: true, value: 2 });
    expect(typed("29", { min: 0, max: 100 })).toEqual({ commit: true, value: 29 });
    expect(typed("150", { min: 0, max: 100 })).toEqual({ commit: false });
    expect(typed("0", { min: 1, max: 100 })).toEqual({ commit: false });
    expect(typed("-", { min: 0 })).toEqual({ commit: false });
  });

  test("typing 150 with max 100: 15 is reported, 150 is clamped on blur", () => {
    const rules = { min: 1, max: 100 };
    expect(typed("15", rules)).toEqual({ commit: true, value: 15 });
    expect(typed("150", rules)).toEqual({ commit: false });
    expect(settled("150", 15, rules)).toEqual({ text: "100", commit: { value: 100 } });
  });

  test("blur on empty when required restores the nearest valid value", () => {
    expect(settled("", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
    expect(settled("-", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
  });

  test("blur on empty when optional stays empty", () => {
    expect(settled("", 5, { allowEmpty: true })).toEqual({ text: "", commit: { value: undefined } });
  });

  test("blur on an unchanged valid number reports nothing", () => {
    expect(settled("29", 29, { min: 0, max: 60 })).toEqual({ text: "29" });
    expect(settled("0", 5, { min: 1, max: 100 })).toEqual({ text: "1", commit: { value: 1 } });
  });
});
