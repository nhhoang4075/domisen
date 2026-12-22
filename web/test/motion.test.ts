import { describe, expect, test } from "bun:test";
import { applyMotion, loadMotion, saveMotion } from "../src/motion.ts";

function memory() {
  const data: Record<string, string> = {};
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k], data };
}

describe("motion", () => {
  test("follows the device by default; only reduced is stored", () => {
    const s = memory();
    expect(loadMotion(s)).toBe("auto");
    saveMotion("reduced", s);
    expect(loadMotion(s)).toBe("reduced");
    saveMotion("auto", s);
    expect(s.data["domisen-motion"]).toBeUndefined();
  });

  test("sets data-motion on the root, removes it for auto", () => {
    const root = { dataset: {} as Record<string, string | undefined> };
    applyMotion("reduced", root);
    expect(root.dataset.motion).toBe("reduced");
    applyMotion("auto", root);
    expect(root.dataset.motion).toBeUndefined();
  });
});
