import { describe, expect, test } from "bun:test";
import { applyFont, loadFont, saveFont } from "../src/font.ts";

function memory(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k], data };
}

describe("font", () => {
  test("Geist by default; only the system choice is stored", () => {
    const s = memory();
    expect(loadFont(s)).toBe("geist");
    saveFont("system", s);
    expect(s.data["domisen-font"]).toBe("system");
    expect(loadFont(s)).toBe("system");
    saveFont("geist", s);
    expect(s.data["domisen-font"]).toBeUndefined();
    expect(loadFont(memory({ "domisen-font": "lạ" }))).toBe("geist");
  });

  test("works with Geist when storage is blocked", () => {
    const blocked = { getItem: () => { throw new Error("chặn"); }, setItem: () => { throw new Error("chặn"); }, removeItem: () => { throw new Error("chặn"); } };
    expect(loadFont(blocked)).toBe("geist");
    expect(() => saveFont("system", blocked)).not.toThrow();
  });

  test("sets data-font on the root, removes it for Geist", () => {
    const root = { dataset: {} as Record<string, string | undefined> };
    applyFont("system", root);
    expect(root.dataset.font).toBe("system");
    applyFont("geist", root);
    expect(root.dataset.font).toBeUndefined();
  });

  test("styles.css has a rule for data-font=system", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    expect(css).toContain(':root[data-font="system"]');
  });
});
