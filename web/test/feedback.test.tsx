import { afterEach, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { DeviceCard, send } from "../src/components/DeviceCard.tsx";
import { ModeDock } from "../src/components/ModeDock.tsx";
import { onQuestion } from "../src/confirm.ts";
import { setMode } from "../src/mode.ts";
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

describe("commands waiting for the board", () => {
  test("the device shows a ring until the board reports state", () => {
    startPending("living/fan", () => {});
    expect(renderToString(<DeviceCard device={fan} snapshot={snapshot} online />)).toContain('aria-label="Đang gửi"');

    reactTo({ type: "device", deviceId: "living/fan", state: { on: true, level: 100 }, at: "t" });
    expect(pendingStatus("living/fan")).toBeUndefined();
    expect(renderToString(<DeviceCard device={fan} snapshot={snapshot} online />)).not.toContain('aria-label="Đang gửi"');
  });

  test("a warning stays in place while the command is on its way", () => {
    startPending("living/fan", () => {});
    const html = renderToString(<DeviceCard device={fan} snapshot={snapshot} online warning="Đang mưa" />);
    expect(html).toContain("Đang mưa");
    expect(html).toContain('aria-label="Đang gửi"');
  });

  test("a lost board shows no signal instead of waiting", () => {
    startPending("living/fan", () => {});
    const html = renderToString(<DeviceCard device={fan} snapshot={snapshot} online={false} />);
    expect(html).toContain("Không có tín hiệu");
    expect(html).not.toContain("mất kết nối");
    expect(html).not.toContain('aria-label="Đang gửi"');
  });

  test("a board error ends the wait and shows the reason", () => {
    startPending("living/fan", () => {});
    reactTo({
      type: "event",
      event: event({ kind: "device-error", severity: "warning", deviceId: "living/fan", message: "Quạt phòng khách báo lỗi: thiếu on" }),
    });
    expect(pendingStatus("living/fan")).toBeUndefined();
    expect(toasts()).toMatchObject([{ message: "Quạt phòng khách báo lỗi: thiếu on", tone: "warning" }]);
  });

  test("state arriving before the HTTP response leaves nothing pending", async () => {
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

  test("a rule notification shows a toast; ordinary events do not", () => {
    reactTo({ type: "event", event: event({ kind: "rule-notify", severity: "alarm", message: "Nóng quá" }) });
    reactTo({ type: "event", event: event({ kind: "command", message: "Web: Quạt: bật" }) });
    expect(toasts().map((t) => t.message)).toEqual(["Nóng quá"]);
  });
});

describe("mode buttons", () => {
  test("four modes, the current one marked, each described for screen readers", () => {
    const html = renderToString(<ModeDock mode="away" />);
    for (const m of MODE_BUTTONS) expect(html).toContain(m.label);
    expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
    expect(html).toContain("Vắng nhà");
  });

  test("every mode has at least one action to show in its hint", () => {
    for (const m of MODE_BUTTONS) expect(m.info.length).toBeGreaterThan(0);
  });
});

test("a declined mode change is reported as declined, so no toast follows", async () => {
  const off = onQuestion((question) => question?.answer(false));
  expect(await setMode("home", "away")).toBe(false);
  off();
});
