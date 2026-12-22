import { afterAll, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { App } from "../src/App.tsx";
import { PAGE_PATHS } from "../src/pages.ts";

const g = globalThis as unknown as { location?: unknown };
const saved = g.location;
afterAll(() => {
  g.location = saved;
});

describe("whole page", () => {
  for (const [pathname, hash, expected] of [
    ["/", "", "Phòng khách"],
    ["/charts", "", "Nhiệt độ"],
    ["/automation", "", "Thêm luật"],
    ["/log", "", "Nhật ký"],
    ["/settings", "", "Thẻ từ"],
    ["/khong-co", "", "Phòng khách"],
    ["/", "#charts", "Nhiệt độ"],
    ["/", "#bieu-do", "Nhiệt độ"],
    ["/", "#tu-dong", "Thêm luật"],
    ["/", "#nhat-ky", "Nhật ký"],
    ["/", "#cai-dat", "Thẻ từ"],
    ["/", "#constructor", "Phòng khách"],
  ] as const) {
    test(`${pathname}${hash} renders`, () => {
      g.location = { pathname, hash, protocol: "http:", host: "localhost:3000" };
      const html = renderToString(<App />);
      expect(html).toContain("Domisen");
      expect(html).toContain(expected);
      expect(html).toContain("Đang nối máy chủ");
    });
  }

  test("tabs link to real paths", () => {
    g.location = { pathname: "/", hash: "", protocol: "http:", host: "localhost:3000" };
    const html = renderToString(<App />);
    for (const path of PAGE_PATHS) expect(html).toContain(`href="${path}"`);
  });
});
