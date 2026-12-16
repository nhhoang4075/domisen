import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { Happening, RECENT_EVENTS, StatusStrip, summaryLine } from "../src/components/Happening.tsx";
import { Rooms, roomSummary } from "../src/components/Rooms.tsx";
import { DeviceCard } from "../src/components/DeviceCard.tsx";
import { HouseMap, lookOf } from "../src/components/HouseMap.tsx";
import { EMPTY_VIEW, type HouseView } from "../src/houseState.ts";
import { DEVICES, findDevice, type HouseEvent } from "../src/shared.ts";

const online = { status: "online" } as HouseView["nodes"][string];
const calm: HouseView = { ...EMPTY_VIEW, nodes: { guard: online, comfort: online } };
const event = (id: number, severity: HouseEvent["severity"] = "info"): HouseEvent =>
  ({ id, at: "2026-12-16T10:00:00Z", kind: "command", severity, message: `Sự kiện ${id}` }) as HouseEvent;

describe("ô Đang xảy ra", () => {
  test("bình thường thì nói nhà bình thường và chế độ", () => {
    expect(summaryLine(calm)).toEqual({ tone: "good", text: "Mọi thứ bình thường. Chế độ Về nhà." });
  });

  test("báo động thắng mất kết nối, mất kết nối thắng chú ý", () => {
    const alert = (severity: "alarm" | "warning", message: string) => ({ id: message, severity, message, since: "t" }) as HouseView["alerts"][number];
    const down = { ...calm, nodes: { guard: online } };
    expect(summaryLine({ ...down, alerts: [alert("alarm", "Có gas")] })).toEqual({ tone: "alarm", text: "Có gas" });
    expect(summaryLine({ ...down, alerts: [alert("warning", "Cửa sổ mở")] }).text).toBe("Board tiện nghi mất kết nối");
    expect(summaryLine({ ...calm, alerts: [alert("warning", "Cửa sổ mở")] })).toEqual({ tone: "warning", text: "Cửa sổ mở" });
  });

  test("chỉ hiện vài dòng nhật ký mới nhất, kèm đường dẫn sang thẻ Nhật ký", () => {
    const events = [6, 5, 4, 3, 2, 1].map((id) => event(id));
    const html = renderToString(<Happening view={{ ...calm, events }} />);
    expect(html.match(/<li/g)?.length).toBe(RECENT_EVENTS);
    expect(html).toContain("Sự kiện 6");
    expect(html).not.toContain("Sự kiện 1<");
    expect(html).toContain('href="#nhat-ky"');
  });
});

describe("trạng thái trực quan", () => {
  test("cửa sổ mở là cần chú ý, không phải đang chạy; cảm biến khác vẫn là đang chạy", () => {
    expect(lookOf(findDevice("bedroom/window")!, { open: true })).toBe("warning");
    expect(lookOf(findDevice("bedroom/window")!, { open: false })).toBe("idle");
    expect(lookOf(findDevice("balcony/rain")!, { raining: true })).toBe("active");
  });

  test("cửa sổ mở: biểu tượng trên mặt bằng và dòng thiết bị cùng báo chú ý", () => {
    const view = { ...calm, devices: { "bedroom/window": { state: { open: true }, at: "t" } } };
    const html = renderToString(<HouseMap view={view} />);
    expect(html).toContain("Cửa sổ phòng ngủ: Đang mở");
    expect(html).toContain("marker warning");
    expect(html).toContain("Cần chú ý");
    const card = renderToString(<DeviceCard device={findDevice("bedroom/window")!} snapshot={view.devices["bedroom/window"]} online />);
    expect(card).toContain("device warning");
  });

  test("đèn tắt thì chỉ còn công tắc, đèn bật mới có thanh trượt", () => {
    const light = findDevice("living/ceiling-light")!;
    const off = renderToString(<DeviceCard device={light} snapshot={{ state: { on: false, level: 100 }, at: "t" }} online />);
    const on = renderToString(<DeviceCard device={light} snapshot={{ state: { on: true, level: 100 }, at: "t" }} online />);
    expect(off).not.toContain('type="range"');
    expect(on).toContain('type="range"');
  });

  test("board mất kết nối: nói không có tín hiệu, không hiện số cũ", () => {
    const climate = findDevice("living/climate")!;
    const html = renderToString(<DeviceCard device={climate} snapshot={{ state: { temp: 29, humidity: 60 }, at: "t" }} online={false} />);
    expect(html).toContain("Không có tín hiệu");
    expect(html).not.toContain("29°C");
  });
});

describe("thẻ phòng và dải trạng thái", () => {
  test("tóm tắt phòng: yên, đang chạy, cần chú ý, báo động", () => {
    const living = DEVICES.filter((d) => d.id.startsWith("living/"));
    expect(roomSummary(living, calm)).toEqual({ tone: "idle", text: "Đang yên" });
    const lit = { ...calm, devices: { "living/ceiling-light": { state: { on: true, level: 80 }, at: "t" }, "living/fan": { state: { on: true, level: 50 }, at: "t" } } };
    expect(roomSummary(living, lit)).toEqual({ tone: "active", text: "2 đang chạy" });
    const bedroom = DEVICES.filter((d) => d.id.startsWith("bedroom/"));
    expect(roomSummary(bedroom, { ...calm, devices: { "bedroom/window": { state: { open: true }, at: "t" } } })).toEqual({ tone: "warning", text: "Cần chú ý" });
    const kitchen = DEVICES.filter((d) => d.id.startsWith("kitchen/"));
    expect(roomSummary(kitchen, { ...calm, devices: { "kitchen/gas": { state: { alarm: true }, at: "t" } } }).tone).toBe("alarm");
  });

  test("nút Tắt đèn chỉ hiện khi phòng có đèn đang bật; quạt không tính là đèn", () => {
    const fanOnly = { ...calm, devices: { "living/fan": { state: { on: true, level: 50 }, at: "t" } } };
    expect(renderToString(<Rooms view={fanOnly} />)).not.toContain("Tắt đèn");
    const lit = { ...calm, devices: { "living/ceiling-light": { state: { on: true, level: 80 }, at: "t" } } };
    expect(renderToString(<Rooms view={lit} />)).toContain("Tắt đèn");
  });

  test("dải trạng thái hiện câu tóm tắt và nhiệt độ", () => {
    const html = renderToString(<StatusStrip view={{ ...calm, devices: { "living/climate": { state: { temp: 28.1, humidity: 59 }, at: "t" } } }} />);
    expect(html).toContain("Mọi thứ bình thường");
    expect(html).toContain("28.1°C");
  });
});
