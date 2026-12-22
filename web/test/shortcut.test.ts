import { afterEach, describe, expect, test } from "bun:test";
import { onQuestion, type Question } from "../src/confirm.ts";
import { MODE_BUTTONS, modeSentence } from "../src/modes.ts";
import { modeFromSearch, runShortcut } from "../src/shortcut.ts";

describe("lối tắt chế độ", () => {
  test("chỉ nhận bốn chế độ hợp lệ", () => {
    expect(modeFromSearch("?mode=sleep")).toBe("sleep");
    expect(modeFromSearch("?x=1&mode=away")).toBe("away");
    expect(modeFromSearch("?mode=hack")).toBeNull();
    expect(modeFromSearch("")).toBeNull();
  });

  test("câu mô tả chế độ viết hoa chữ đầu, các việc sau viết thường", () => {
    expect(modeSentence("away")).toBe("Tắt đèn trần, đèn ngủ và quạt, khóa cửa chính, bật chống trộm sau 10 giây, tạm dừng tự bật đèn và quạt.");
    for (const m of MODE_BUTTONS) expect(modeSentence(m.id).endsWith(".")).toBe(true);
  });
});

describe("mở lối tắt", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { location: g.location, history: g.history };
  afterEach(() => Object.assign(g, saved));

  test("luôn hỏi xác nhận, không tự đổi chế độ, và dọn ?mode= khỏi địa chỉ", async () => {
    let url = "";
    g.location = { search: "?mode=sleep", pathname: "/", hash: "#home" };
    g.history = { replaceState: (_a: unknown, _b: string, u: string) => (url = u) };
    let shown: Question | null = null;
    const stop = onQuestion((q) => (shown = q));
    try {
      runShortcut();
      expect(url).toBe("/#home");
      expect(shown!.message).toContain("Chuyển sang Đi ngủ?");
      shown!.answer(false);
    } finally {
      stop();
    }
  });

  test("chế độ lạ thì dọn địa chỉ nhưng không hỏi gì", () => {
    let url = "";
    g.location = { search: "?mode=mo-cua", pathname: "/", hash: "" };
    g.history = { replaceState: (_a: unknown, _b: string, u: string) => (url = u) };
    let asked = false;
    const stop = onQuestion((q) => q && (asked = true));
    try {
      runShortcut();
      expect(url).toBe("/");
      expect(asked).toBe(false);
    } finally {
      stop();
    }
  });
});
