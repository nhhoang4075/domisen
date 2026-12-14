import { describe, expect, test } from "bun:test";
import { ask, commandConfirm, modeConfirm } from "../src/confirm.ts";

describe("hỏi lại trước việc khó rút lại", () => {
  test("mở cửa chính thì hỏi, đóng cửa và thiết bị khác thì không", () => {
    expect(commandConfirm("entrance/door", { position: "open" })).toContain("Mở cửa chính");
    expect(commandConfirm("entrance/door", { position: "closed" })).toBeNull();
    expect(commandConfirm("living/curtain", { position: "open" })).toBeNull();
    expect(commandConfirm("living/fan", { on: true })).toBeNull();
  });

  test("Về nhà mở cửa nên luôn hỏi; từ Vắng nhà thì nói rõ là tắt chống trộm", () => {
    expect(modeConfirm("sleep", "home")).toContain("mở cửa chính");
    expect(modeConfirm(undefined, "home")).toContain("mở cửa chính");
    const fromAway = modeConfirm("away", "home");
    expect(fromAway).toContain("tắt chống trộm");
    expect(fromAway).toContain("mở cửa chính");
  });

  test("rời Vắng nhà sang chế độ khác thì hỏi; các trường hợp còn lại không hỏi", () => {
    expect(modeConfirm("away", "sleep")).toContain("tắt chống trộm");
    expect(modeConfirm("away", "guest")).toContain("tắt chống trộm");
    expect(modeConfirm("home", "away")).toBeNull();
    expect(modeConfirm("home", "sleep")).toBeNull();
    expect(modeConfirm("home", "home")).toBeNull();
    expect(modeConfirm("away", "away")).toBeNull();
  });

  test("không có câu hỏi thì coi như đồng ý; ngoài trình duyệt cũng vậy", () => {
    expect(ask(null)).toBe(true);
    expect(ask("Mở cửa chính?")).toBe(true);
  });

  test("trong trình duyệt thì theo câu trả lời của hộp thoại", () => {
    const g = globalThis as { window?: unknown };
    const saved = g.window;
    const asked: string[] = [];
    g.window = { confirm: (q: string) => (asked.push(q), false) };
    try {
      expect(ask("Mở cửa chính?")).toBe(false);
      expect(ask(null)).toBe(true);
      expect(asked).toEqual(["Mở cửa chính?"]);
    } finally {
      g.window = saved;
    }
  });
});
