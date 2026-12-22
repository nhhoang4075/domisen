import { describe, expect, test } from "bun:test";
import { lock } from "../src/auth.ts";
import { recall, remember } from "../src/cache.ts";

describe("cache", () => {
  test("keeps page data until the app is locked", () => {
    remember("cards", ["a"]);
    expect(recall<string[]>("cards")).toEqual(["a"]);
    lock();
    expect(recall("cards")).toBeUndefined();
  });
});
