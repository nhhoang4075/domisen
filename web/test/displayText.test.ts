import { describe, expect, test } from "bun:test";
import { displayTextTooLong } from "../src/components/DeviceCard.tsx";

describe("door display text", () => {
  test("at most 4 lines of 16 characters", () => {
    expect(displayTextTooLong("Chào mừng\nvề nhà")).toBe(false);
    expect(displayTextTooLong("a".repeat(16))).toBe(false);
    expect(displayTextTooLong("a".repeat(17))).toBe(true);
    expect(displayTextTooLong("1\n2\n3\n4")).toBe(false);
    expect(displayTextTooLong("1\n2\n3\n4\n5")).toBe(true);
  });

  test("counts Vietnamese characters, not bytes", () => {
    expect(displayTextTooLong("ễ".repeat(16))).toBe(false);
    expect(displayTextTooLong("ễ".repeat(17))).toBe(true);
    expect(displayTextTooLong("Chào mừng về nhà")).toBe(false);
  });
});
