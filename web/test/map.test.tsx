import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EventLog, matches } from "../src/components/EventLog.tsx";
import { HouseMap, lookOf, MARKERS, tapCommand } from "../src/components/HouseMap.tsx";
import { RulesEditor } from "../src/components/RulesEditor.tsx";
import { EMPTY_VIEW } from "../src/houseState.ts";
import { DEVICES, findDevice, type HouseEvent } from "../src/shared.ts";

const dev = (id: string) => findDevice(id)!;

describe("mặt bằng nhà", () => {
  test("mọi thiết bị đều có vị trí trên bản vẽ", () => {
    expect(DEVICES.filter((d) => !MARKERS[d.id]).map((d) => d.id)).toEqual([]);
  });

  test("bấm: đèn đảo bật tắt, cửa và giàn phơi đổi vị trí, cảm biến không gửi gì", () => {
    expect(tapCommand(dev("living/ceiling-light"), { on: true, level: 80 })).toEqual({ on: false });
    expect(tapCommand(dev("living/fan"), undefined)).toEqual({ on: true });
    expect(tapCommand(dev("entrance/door"), { position: "closed" })).toEqual({ position: "open" });
    expect(tapCommand(dev("entrance/door"), { position: "open" })).toEqual({ position: "closed" });
    expect(tapCommand(dev("balcony/clothesline"), { position: "out" })).toEqual({ position: "in" });
    expect(tapCommand(dev("kitchen/gas"), { alarm: true })).toBeNull();
    expect(tapCommand(dev("entrance/display"), { text: "" })).toBeNull();
  });

  test("màu: đang chạy, nguy hiểm, chưa có dữ liệu", () => {
    expect(lookOf(dev("living/ceiling-light"), { on: true })).toBe("active");
    expect(lookOf(dev("kitchen/gas"), { alarm: true })).toBe("alarm");
    expect(lookOf(dev("house/alarm"), { on: true })).toBe("alarm");
    expect(lookOf(dev("living/wall-button"), { pressed: false })).toBe("idle");
    expect(lookOf(dev("balcony/rain"), undefined)).toBe("unknown");
  });

  test("dựng được HTML, có nhãn đọc được cho từng thiết bị", () => {
    const html = renderToString(<HouseMap view={{ ...EMPTY_VIEW, devices: { "living/climate": { state: { temp: 29, humidity: 60 }, at: "t" } } }} />);
    expect(html).toContain("4. Nhiệt độ, độ ẩm: 29°C, 60%");
    expect(html).toContain(">Phòng khách<");
  });

  test("cảm biến hai trạng thái đọc bằng chữ riêng: cửa sổ đóng/mở, nút chạm, mưa", () => {
    const view = {
      ...EMPTY_VIEW,
      devices: {
        "bedroom/window": { state: { open: false }, at: "t" },
        "living/wall-button": { state: { pressed: true }, at: "t" },
        "balcony/rain": { state: { raining: false }, at: "t" },
      },
    };
    const html = renderToString(<HouseMap view={view} />);
    expect(html).toContain("Cửa sổ phòng ngủ: Đang đóng");
    expect(html).toContain("Nút cảm ứng: Đang chạm");
    expect(html).toContain("Cảm biến mưa: Không mưa");
  });
});

describe("nhật ký và luật", () => {
  const e = (id: number, kind: string, severity: HouseEvent["severity"]): HouseEvent => ({ id, at: "2026-12-14T10:00:00Z", kind, severity, deviceId: null, message: `m${id}`, data: null });

  test("lọc nhật ký", () => {
    expect(matches(e(1, "gas", "alarm"), "important")).toBe(true);
    expect(matches(e(2, "command", "info"), "important")).toBe(false);
    expect(matches(e(3, "rule-notify", "info"), "rule")).toBe(true);
    expect(renderToString(<EventLog live={[e(1, "gas", "alarm")]} />)).toContain("m1");
  });

  test("trình sửa luật dựng được", () => {
    const html = renderToString(<RulesEditor />);
    expect(html).toContain("Thêm luật");
    expect(html).toContain("Của bạn");
    expect(html).toContain("Có sẵn");
  });
});
