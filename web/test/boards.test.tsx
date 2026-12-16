import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { formatAgo, formatDuration } from "../src/boards.ts";
import { BoardsPanel } from "../src/components/BoardsPanel.tsx";
import { EMPTY_VIEW, type HouseView } from "../src/houseState.ts";

describe("formatDuration", () => {
  test("giây, phút, giờ, ngày", () => {
    expect(formatDuration(0)).toBe("0 giây");
    expect(formatDuration(45)).toBe("45 giây");
    expect(formatDuration(60)).toBe("1 phút");
    expect(formatDuration(12 * 60 + 59)).toBe("12 phút");
    expect(formatDuration(3 * 3600)).toBe("3 giờ");
    expect(formatDuration(3 * 3600 + 5 * 60)).toBe("3 giờ 5 phút");
    expect(formatDuration(2 * 86400)).toBe("2 ngày");
    expect(formatDuration(2 * 86400 + 4 * 3600 + 59)).toBe("2 ngày 4 giờ");
    expect(formatDuration(-5)).toBe("0 giây");
  });
});

describe("formatAgo", () => {
  const now = Date.parse("2026-12-16T10:00:00Z");
  test("chưa thấy, vừa xong, giây trước, phút trước", () => {
    expect(formatAgo(null, now)).toBe("chưa thấy");
    expect(formatAgo("2026-12-16T09:59:58Z", now)).toBe("vừa xong");
    expect(formatAgo("2026-12-16T09:59:30Z", now)).toBe("30 giây trước");
    expect(formatAgo("2026-12-16T09:50:00Z", now)).toBe("10 phút trước");
  });
});

const view = (over: Partial<HouseView>): HouseView => ({ ...EMPTY_VIEW, ...over });

describe("BoardsPanel", () => {
  test("board chạy: hiện thời gian chạy; board mất kết nối: hiện mất kết nối", () => {
    const html = renderToString(
      <BoardsPanel
        view={view({
          nodes: {
            guard: { status: "online", uptime: 3700, at: "a", lastSeen: new Date().toISOString() },
            comfort: { status: "offline", uptime: null, at: "b", lastSeen: null },
          },
        })}
      />,
    );
    expect(html).toContain("Tình trạng board");
    expect(html).toContain("Đang chạy");
    expect(html).toContain("Chạy được 1 giờ 1 phút");
    expect(html).toContain("Mất kết nối");
    expect(html).toContain("chưa thấy");
  });

  test("có cảnh báo im lặng thì ghi 'có thể đã treo'; chưa có tin thì ghi chưa có tin", () => {
    const html = renderToString(
      <BoardsPanel
        view={view({
          nodes: { guard: { status: "online", uptime: 10, at: "a", lastSeen: "2026-12-16T00:00:00Z" } },
          alerts: [{ id: "node-silent:guard", severity: "warning", message: "x", since: "s" }],
        })}
      />,
    );
    expect(html).toContain("Im lặng, có thể đã treo");
    expect(html).toContain("Chưa có tin");
  });
});
