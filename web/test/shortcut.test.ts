import { afterEach, describe, expect, test } from "bun:test";
import { onQuestion, type Question } from "../src/confirm.ts";
import { MODE_BUTTONS, modeSentence } from "../src/modes.ts";
import { modeFromSearch, runShortcut } from "../src/shortcut.ts";

describe("mode shortcuts", () => {
  test("accepts only the four modes", () => {
    expect(modeFromSearch("?mode=sleep")).toBe("sleep");
    expect(modeFromSearch("?x=1&mode=away")).toBe("away");
    expect(modeFromSearch("?mode=hack")).toBeNull();
    expect(modeFromSearch("")).toBeNull();
  });

  test("the description capitalizes only the first action", () => {
    expect(modeSentence("away")).toBe("Tắt đèn trần, đèn ngủ và quạt, khóa cửa chính, bật chống trộm sau 10 giây, tạm dừng tự bật đèn và quạt.");
    for (const m of MODE_BUTTONS) expect(modeSentence(m.id).endsWith(".")).toBe(true);
  });
});

describe("opening a shortcut", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { location: g.location, history: g.history };
  afterEach(() => Object.assign(g, saved));

  test("always confirms, never changes the mode by itself, and removes ?mode=", async () => {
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

  test("unknown mode: cleans the address without asking", () => {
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
