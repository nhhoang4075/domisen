import { describe, expect, test } from "bun:test";
import { displayTextTooLong } from "../src/components/DeviceCard.tsx";

describe("chữ trên màn hình cửa", () => {
  test("tối đa 4 dòng, mỗi dòng 16 ký tự", () => {
    expect(displayTextTooLong("Chào mừng\nvề nhà")).toBe(false);
    expect(displayTextTooLong("a".repeat(16))).toBe(false);
    expect(displayTextTooLong("a".repeat(17))).toBe(true);
    expect(displayTextTooLong("1\n2\n3\n4")).toBe(false);
    expect(displayTextTooLong("1\n2\n3\n4\n5")).toBe(true);
  });

  test("đếm ký tự tiếng Việt có dấu theo ký tự, không theo byte", () => {
    expect(displayTextTooLong("ễ".repeat(16))).toBe(false);
    expect(displayTextTooLong("ễ".repeat(17))).toBe(true);
    expect(displayTextTooLong("Chào mừng về nhà")).toBe(false); // đúng 16 ký tự
  });
});
