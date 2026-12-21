import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { ThemeSwitch } from "../src/components/ThemeSwitch.tsx";
import { applyTheme, loadTheme, saveTheme } from "../src/theme.ts";

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

describe("giao diện sáng, tối", () => {
  test("nhớ lựa chọn; chưa chọn hoặc giá trị lạ thì theo máy", () => {
    const storage = fakeStorage();
    expect(loadTheme(storage)).toBe("auto");
    saveTheme("dark", storage);
    expect(loadTheme(storage)).toBe("dark");
    saveTheme("auto", storage);
    expect(loadTheme(storage)).toBe("auto");
    storage.setItem("domisen-theme", "hong");
    expect(loadTheme(storage)).toBe("auto");
  });

  test("chọn sáng hoặc tối thì đánh dấu lên thẻ gốc, theo máy thì gỡ dấu", () => {
    const root = { dataset: {} as Record<string, string | undefined> };
    applyTheme("dark", root);
    expect(root.dataset.theme).toBe("dark");
    applyTheme("auto", root);
    expect("theme" in root.dataset).toBe(false);
  });

  test("trình duyệt chặn localStorage thì vẫn chạy, theo máy", () => {
    const blocked = { getItem: () => { throw new Error("chặn"); }, setItem: () => { throw new Error("chặn"); }, removeItem: () => { throw new Error("chặn"); } };
    expect(loadTheme(blocked)).toBe("auto");
    expect(() => saveTheme("light", blocked)).not.toThrow();
  });

  test("có đủ ba nút, mỗi nút có tên đọc được", () => {
    const html = renderToString(<ThemeSwitch />);
    for (const label of ["Tự động", "Sáng", "Tối"]) expect(html).toContain(`>${label}</button>`);
    expect(html).toContain('aria-label="Giao diện"');
  });
});

test("hai khối màu tối trong styles.css giống nhau", async () => {
  const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
  const vars = (selector: string) => {
    const body = css.slice(css.indexOf("{", css.indexOf(selector)) + 1);
    return body.slice(0, body.indexOf("}")).split(";").map((l) => l.trim()).filter(Boolean);
  };
  const auto = vars(':root:not([data-theme="light"])');
  expect(auto.length).toBeGreaterThan(10);
  expect(vars(':root[data-theme="dark"] {')).toEqual(auto);
});
