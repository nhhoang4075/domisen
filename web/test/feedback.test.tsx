// Phản hồi cho người bấm: lệnh đang chờ board, board từ chối lệnh, chế độ có giải thích ngay trên nút.
import { afterEach, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { DeviceCard, send } from "../src/components/DeviceCard.tsx";
import { ModeDock } from "../src/components/ModeDock.tsx";
import { MODE_BUTTONS } from "../src/modes.ts";
import { dismiss, onToasts, type Toast } from "../src/notify.ts";
import { pendingStatus, settlePending, startPending } from "../src/pending.ts";
import { DEVICES, type HouseEvent } from "../src/shared.ts";
import { reactTo } from "../src/useHouse.ts";

const fan = DEVICES.find((d) => d.id === "living/fan")!;
const snapshot = { state: { on: false, level: 100 }, at: "t" };

function toasts(): Toast[] {
  let current: Toast[] = [];
  onToasts((t) => (current = t))();
  return current;
}

afterEach(() => {
  settlePending("living/fan");
  toasts().forEach((t) => dismiss(t.id));
});

const event = (e: Partial<HouseEvent>): HouseEvent => ({
  id: 1,
  at: "2026-12-14T10:00:00.000Z",
  kind: "command",
  severity: "info",
  deviceId: null,
  message: "",
  data: null,
  ...e,
});

describe("lệnh đang chờ board", () => {
  test("ô thiết bị hiện 'đang gửi...' tới khi board gửi state", () => {
    startPending("living/fan", () => {});
    expect(renderToString(<DeviceCard device={fan} snapshot={snapshot} online />)).toContain("đang gửi...");

    reactTo({ type: "device", deviceId: "living/fan", state: { on: true, level: 100 }, at: "t" });
    expect(pendingStatus("living/fan")).toBeUndefined();
    expect(renderToString(<DeviceCard device={fan} snapshot={snapshot} online />)).not.toContain("đang gửi...");
  });

  test("bo mạch mất kết nối thì ô thiết bị chỉ ghi 'Không có tín hiệu', không hiện chờ", () => {
    startPending("living/fan", () => {});
    const html = renderToString(<DeviceCard device={fan} snapshot={snapshot} online={false} />);
    expect(html).toContain("Không có tín hiệu");
    expect(html).not.toContain("mất kết nối");
    expect(html).not.toContain("đang gửi...");
  });

  test("board báo lỗi thì thôi chờ và hiện lý do", () => {
    startPending("living/fan", () => {});
    reactTo({
      type: "event",
      event: event({ kind: "device-error", severity: "warning", deviceId: "living/fan", message: "Quạt phòng khách báo lỗi: thiếu on" }),
    });
    expect(pendingStatus("living/fan")).toBeUndefined();
    expect(toasts()).toMatchObject([{ message: "Quạt phòng khách báo lỗi: thiếu on", tone: "warning" }]);
  });

  test("board trả state trước khi server trả lời HTTP thì không còn chờ", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      reactTo({ type: "device", deviceId: "living/fan", state: { on: true, level: 100 }, at: "t" });
      return new Response("{}", { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    try {
      send("living/fan", { on: true });
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(pendingStatus("living/fan")).toBeUndefined();
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test("luật báo tin thì hiện thông báo; sự kiện thường thì không", () => {
    reactTo({ type: "event", event: event({ kind: "rule-notify", severity: "alarm", message: "Nóng quá" }) });
    reactTo({ type: "event", event: event({ kind: "command", message: "Web: Quạt: bật" }) });
    expect(toasts().map((t) => t.message)).toEqual(["Nóng quá"]);
  });
});

describe("nút chế độ", () => {
  test("đủ bốn chế độ, chế độ hiện tại được đánh dấu, mỗi nút nói rõ việc nó làm cho người dùng đọc màn hình", () => {
    const html = renderToString(<ModeDock mode="away" />);
    for (const m of MODE_BUTTONS) expect(html).toContain(m.label);
    expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
    expect(html).toContain("Vắng nhà");
  });

  test("mỗi chế độ có ít nhất một việc để hiện trong gợi ý", () => {
    for (const m of MODE_BUTTONS) expect(m.info.length).toBeGreaterThan(0);
  });
});
