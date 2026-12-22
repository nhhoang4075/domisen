import { describe, expect, test } from "bun:test";
import { ask, commandConfirm, modeConfirm, onQuestion, splitQuestion, type Question } from "../src/confirm.ts";

describe("confirmation before risky actions", () => {
  test("opening the door asks, closing it and other devices do not", () => {
    expect(commandConfirm("entrance/door", { position: "open" })).toContain("Mở cửa chính");
    expect(commandConfirm("entrance/door", { position: "closed" })).toBeNull();
    expect(commandConfirm("kitchen/exhaust-fan", { on: true })).toBeNull();
    expect(commandConfirm("living/fan", { on: true })).toBeNull();
  });

  test("extending the clothesline in rain asks; pulling in or dry weather does not", () => {
    expect(commandConfirm("balcony/clothesline", { position: "out" }, true)).toContain("Trời đang mưa");
    expect(commandConfirm("balcony/clothesline", { position: "out" }, false)).toBeNull();
    expect(commandConfirm("balcony/clothesline", { position: "in" }, true)).toBeNull();
    expect(commandConfirm("living/fan", { on: true }, true)).toBeNull();
  });

  test(`"home" opens the door so it always asks; from away it says it disarms`, () => {
    expect(modeConfirm("sleep", "home")).toContain("mở cửa chính");
    expect(modeConfirm(undefined, "home")).toContain("mở cửa chính");
    const fromAway = modeConfirm("away", "home");
    expect(fromAway).toContain("tắt chống trộm");
    expect(fromAway).toContain("mở cửa chính");
  });

  test("leaving away for another mode asks; other changes do not", () => {
    expect(modeConfirm("away", "sleep")).toContain("tắt chống trộm");
    expect(modeConfirm("away", "guest")).toContain("tắt chống trộm");
    expect(modeConfirm("home", "away")).toBeNull();
    expect(modeConfirm("home", "sleep")).toBeNull();
    expect(modeConfirm("home", "home")).toBeNull();
    expect(modeConfirm("away", "away")).toBeNull();
  });

  test("no question means yes, outside a browser too", async () => {
    expect(await ask(null)).toBe(true);
    expect(await ask("Mở cửa chính?")).toBe(true);
  });

  test("with a dialog, waits for the user and returns the answer", async () => {
    let shown: Question | null = null;
    const stop = onQuestion((q) => (shown = q));
    try {
      const answer = ask("Mở cửa chính?");
      expect(shown!).toMatchObject({ message: "Mở cửa chính?" });
      shown!.answer(false);
      expect(await answer).toBe(false);
      expect(shown).toBeNull();
    } finally {
      stop();
    }
  });

  test("a new question cancels the unanswered one", async () => {
    let shown: Question | null = null;
    const stop = onQuestion((q) => (shown = q));
    try {
      const first = ask("Câu một?");
      const second = ask("Câu hai?");
      expect(await first).toBe(false);
      shown!.answer(true);
      expect(await second).toBe(true);
    } finally {
      stop();
    }
  });

  test("splits a question into title and explanation", () => {
    expect(splitQuestion("Mở cửa chính? Cửa sẽ tự đóng sau 10 giây.")).toEqual(["Mở cửa chính?", "Cửa sẽ tự đóng sau 10 giây."]);
    expect(splitQuestion("Xoá luật này?")).toEqual(["Xoá luật này?", ""]);
  });
});
