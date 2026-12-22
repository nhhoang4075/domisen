// Dựng cả trang ở từng thẻ (tab) để bắt lỗi khi vẽ, vì máy làm việc không có trình duyệt.
// renderToString không chạy useEffect, nên không mở WebSocket hay gọi API.

import { afterAll, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { App } from "../src/App.tsx";

const g = globalThis as unknown as { location?: unknown };
const saved = g.location;
afterAll(() => {
  g.location = saved;
});

describe("cả trang", () => {
  for (const [hash, expected] of [
    ["", "Phòng khách"],
    ["#dieu-khien", "Mặt bằng"],
    ["#charts", "Nhiệt độ"],
    ["#automation", "Thêm luật"],
    ["#log", "Nhật ký"],
    ["#settings", "Thẻ từ"],
    ["#khong-co", "Phòng khách"],
    // đường dẫn cũ bằng tiếng Việt vẫn mở đúng mục
    ["#bieu-do", "Nhiệt độ"],
    ["#tu-dong", "Thêm luật"],
    ["#nhat-ky", "Nhật ký"],
    ["#cai-dat", "Thẻ từ"],
    ["#nha", "Phòng khách"],
  ] as const) {
    test(`thẻ ${hash || "mặc định"} vẽ được`, () => {
      g.location = { hash, protocol: "http:", host: "localhost:3000" };
      const html = renderToString(<App />);
      expect(html).toContain("Domisen");
      expect(html).toContain(expected);
      expect(html).toContain("Đang nối máy chủ");
    });
  }
});
