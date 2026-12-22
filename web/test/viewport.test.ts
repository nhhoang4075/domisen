import { describe, expect, test } from "bun:test";
import { keyboardHealer, opensKeyboard } from "../src/viewport.ts";

const field = { tagName: "INPUT", type: "text" };
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("bars after the keyboard closes", () => {
  test("only text fields open the keyboard", () => {
    expect(opensKeyboard(field)).toBe(true);
    expect(opensKeyboard({ tagName: "TEXTAREA" })).toBe(true);
    expect(opensKeyboard({ tagName: "INPUT", type: "password" })).toBe(true);
    expect(opensKeyboard({ tagName: "INPUT", type: "range" })).toBe(false);
    expect(opensKeyboard({ tagName: "BUTTON" })).toBe(false);
    expect(opensKeyboard(null)).toBe(false);
  });

  test("the page is nudged once, only after typing has ended", async () => {
    let typing = true;
    let nudges = 0;
    const healer = keyboardHealer(() => typing, () => nudges++, 5);
    healer.changed();
    await pause();
    expect(nudges).toBe(0);
    healer.focused(field);
    healer.changed();
    await pause();
    expect(nudges).toBe(0);
    typing = false;
    healer.changed();
    healer.changed();
    await pause();
    healer.changed();
    await pause();
    expect(nudges).toBe(1);
  });
});
