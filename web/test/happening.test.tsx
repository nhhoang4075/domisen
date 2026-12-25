import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { arrivalTime, Chips, Happening, lastArrival, personOf, RECENT_EVENTS, StatusPill, summaryLine } from "../src/components/Happening.tsx";
import { offlineSummary, offlineText, RoomPanel, roomSummary } from "../src/components/RoomPanel.tsx";
import { DeviceCard } from "../src/components/DeviceCard.tsx";
import { HouseMap, lookOf } from "../src/components/HouseMap.tsx";
import { EMPTY_VIEW, type HouseView } from "../src/houseState.ts";
import { DEVICES, findDevice, type HouseEvent } from "../src/shared.ts";

const online = { status: "online" } as HouseView["nodes"][string];
const calm: HouseView = { ...EMPTY_VIEW, nodes: { guard: online, comfort: online } };
const event = (id: number, severity: HouseEvent["severity"] = "info"): HouseEvent =>
  ({ id, at: "2026-12-16T10:00:00Z", kind: "command", severity, message: `Sự kiện ${id}` }) as HouseEvent;

describe("happening panel", () => {
  test("normally reports a calm home and the mode", () => {
    expect(summaryLine(calm)).toEqual({ tone: "good", text: "Mọi thứ bình thường" });
  });

  test("alarm beats disconnection, disconnection beats attention", () => {
    const alert = (severity: "alarm" | "warning", message: string) => ({ id: message, severity, message, since: "t" }) as HouseView["alerts"][number];
    const down = { ...calm, nodes: { guard: online } };
    expect(summaryLine({ ...down, alerts: [alert("alarm", "Có gas")] })).toEqual({ tone: "alarm", text: "Có gas", since: "t" });
    expect(summaryLine({ ...down, alerts: [alert("warning", "Cửa sổ mở")] }).text).toBe("Bo mạch tiện nghi mất kết nối");
    expect(summaryLine({ ...calm, alerts: [alert("warning", "Cửa sổ mở")] })).toEqual({ tone: "warning", text: "Cửa sổ mở", since: "t" });
  });

  test("a board that stays down gets a short line on the map, so it fits beside the chips", () => {
    const long = "Board comfort mất kết nối hơn 5 phút. Kiểm tra nguồn và WiFi của board.";
    const alert = { id: "node:comfort", severity: "alarm", message: long, since: "t" } as HouseView["alerts"][number];
    const down = { ...calm, nodes: { guard: online }, alerts: [alert] };
    expect(summaryLine(down)).toEqual({ tone: "alarm", text: "Bo mạch tiện nghi mất kết nối", since: "t" });
  });

  test("shows only the latest log rows with a link to the log tab", () => {
    const events = [6, 5, 4, 3, 2, 1].map((id) => event(id));
    const html = renderToString(<Happening view={{ ...calm, events }} />);
    expect(html.match(/<li/g)?.length).toBe(RECENT_EVENTS);
    expect(html).toContain("Sự kiện 6");
    expect(html).not.toContain("Sự kiện 1<");
    expect(html).toContain('href="/log"');
  });
});

describe("visual state", () => {
  test("an open window needs attention rather than running; other sensors are running", () => {
    expect(lookOf(findDevice("bedroom/window")!, { open: true })).toBe("warning");
    expect(lookOf(findDevice("bedroom/window")!, { open: false })).toBe("idle");
    expect(lookOf(findDevice("balcony/rain")!, { raining: true })).toBe("active");
  });

  test("an open window is flagged on both the plan and the device row", () => {
    const view = { ...calm, devices: { "bedroom/window": { state: { open: true }, at: "t" } } };
    const html = renderToString(<HouseMap view={view} />);
    expect(html).toContain("Cửa sổ phòng ngủ: Đang mở");
    expect(html).toContain("mk warn");
    const card = renderToString(<DeviceCard device={findDevice("bedroom/window")!} snapshot={view.devices["bedroom/window"]} online />);
    expect(card).toContain("dev warning");
  });

  test("an off light shows only the switch, an on light has a slider", () => {
    const light = findDevice("living/ceiling-light")!;
    const off = renderToString(<DeviceCard device={light} snapshot={{ state: { on: false, level: 100 }, at: "t" }} online />);
    const on = renderToString(<DeviceCard device={light} snapshot={{ state: { on: true, level: 100 }, at: "t" }} online />);
    expect(off).not.toContain('type="range"');
    expect(on).toContain('type="range"');
  });

  test("a lost board says no signal and shows no old value", () => {
    const climate = findDevice("living/climate")!;
    const html = renderToString(<DeviceCard device={climate} snapshot={{ state: { temp: 29, humidity: 60 }, at: "t" }} online={false} />);
    expect(html).toContain("Không có tín hiệu");
    expect(html).not.toContain("29°C");
  });
});

describe("room label and status strip", () => {
  test("room summary: calm, running, attention, alarm", () => {
    const living = DEVICES.filter((d) => d.id.startsWith("living/"));
    expect(roomSummary(living, calm)).toEqual({ tone: "idle", text: "Tắt hết" });
    const lit = { ...calm, devices: { "living/ceiling-light": { state: { on: true, level: 80 }, at: "t" }, "living/fan": { state: { on: true, level: 50 }, at: "t" } } };
    expect(roomSummary(living, lit)).toEqual({ tone: "active", text: "2 đang chạy" });
    const bedroom = DEVICES.filter((d) => d.id.startsWith("bedroom/"));
    expect(roomSummary(bedroom, { ...calm, devices: { "bedroom/window": { state: { open: true }, at: "t" } } })).toEqual({ tone: "warning", text: "Cần chú ý" });
    const kitchen = DEVICES.filter((d) => d.id.startsWith("kitchen/"));
    expect(roomSummary(kitchen, { ...calm, devices: { "kitchen/gas": { state: { alarm: true }, at: "t" } } })?.tone).toBe("alarm");
  });

  test("a sensor-only room has no summary label", () => {
    const sensors = DEVICES.filter((d) => ["living/climate", "living/light-sensor", "living/wall-button"].includes(d.id));
    expect(roomSummary(sensors, calm)).toBeNull();
  });

  test("the room panel lists the selected room's devices", () => {
    const html = renderToString(<RoomPanel view={calm} room="kitchen" />);
    expect(html).toContain("Bếp");
    expect(html).toContain('aria-label="Cảm biến gas"');
    expect(html).not.toContain("Đèn trần");
  });

  test("a lost board is mentioned once at the top, not on each device", () => {
    const down = { ...calm, nodes: { guard: online, comfort: { status: "offline" } as HouseView["nodes"][string] }, devices: { "living/fan": { state: { on: true, level: 50 }, at: "t" }, "living/climate": { state: { temp: 29, humidity: 60 }, at: "t" } } };
    const html = renderToString(<RoomPanel view={down} room="living" />);
    expect(html.match(/mất kết nối/gi)?.length).toBe(2);
    expect(html).toContain("Bo mạch Tiện nghi mất kết nối");
    expect(html).not.toContain("board");
    expect(html).toContain("Không có tín hiệu");
  });

  test("on disconnection the alarm still takes priority", () => {
    expect(offlineSummary([], { tone: "idle", text: "Tắt hết" })).toEqual({ tone: "idle", text: "Tắt hết" });
    expect(offlineSummary(["comfort"], { tone: "idle", text: "Tắt hết" })).toEqual({ tone: "warning", text: "Mất kết nối" });
    expect(offlineSummary(["comfort"], null)).toEqual({ tone: "warning", text: "Mất kết nối" });
    expect(offlineSummary(["guard"], { tone: "alarm", text: "Báo động" })?.text).toBe("Báo động");
    expect(offlineText(["guard", "comfort"])).toBe("Bo mạch An ninh, Tiện nghi mất kết nối");
  });

  test("the status pill shows the summary sentence", () => {
    expect(renderToString(<StatusPill view={calm} />)).toContain("Mọi thứ bình thường");
  });
});

describe("who came home", () => {
  const card = (id: number, at: string, name: string | null, severity: HouseEvent["severity"] = "info"): HouseEvent =>
    ({ id, at, kind: "card", severity, message: name ? `Quẹt thẻ đã đăng ký "${name}" ở cửa` : "Quẹt thẻ lạ ở cửa", data: name ? { uid: "X", name } : { uid: "X" } }) as HouseEvent;

  test("takes the last registered card, ignoring unknown cards", () => {
    const events = [card(3, "2026-12-22T12:00:00Z", null, "warning"), card(2, "2026-12-22T11:00:00Z", "Thẻ của Biên"), card(1, "2026-12-22T10:00:00Z", "Thẻ của Hoàng")];
    expect(lastArrival(events)).toEqual({ name: "Biên", at: "2026-12-22T11:00:00Z" });
    expect(lastArrival([events[0]!])).toBeNull();
  });

  test("reads the name from the log sentence when data has none", () => {
    const old = { ...card(1, "2026-12-22T10:00:00Z", "Thẻ Hoàng"), data: null } as HouseEvent;
    expect(lastArrival([old])?.name).toBe("Hoàng");
  });

  test(`strips the "card of" prefix from the name`, () => {
    expect(personOf("Thẻ của Hoàng")).toBe("Hoàng");
    expect(personOf("Thẻ Biên")).toBe("Biên");
    expect(personOf("Chìa khóa nhà")).toBe("Chìa khóa nhà");
  });

  test("arrival time: hour only today, with date otherwise", () => {
    const now = new Date(2026, 11, 22, 20, 0);
    expect(arrivalTime(new Date(2026, 11, 22, 19, 5).toISOString(), now)).toBe("19:05");
    expect(arrivalTime(new Date(2026, 11, 21, 19, 5).toISOString(), now)).toBe("19:05 21/12");
  });

  test("chips show who came home, temperature and humidity", () => {
    const view = { ...calm, events: [card(1, new Date().toISOString(), "Thẻ của Hoàng")], devices: { "living/climate": { state: { temp: 28.1, humidity: 59 }, at: "t" } } };
    const html = renderToString(<Chips view={view} />).replaceAll("<!-- -->", "");
    expect(html).toContain("Hoàng về lúc");
    expect(html).toContain("28.1°C");
    expect(html).toContain("59%");
  });
});

describe("clothesline out in the rain", () => {
  const wet = { ...calm, devices: { "balcony/rain": { state: { raining: true }, at: "t" }, "balcony/clothesline": { state: { position: "out" }, at: "t" } } };
  const dry = { ...wet, devices: { ...wet.devices, "balcony/rain": { state: { raining: false }, at: "t" } } };
  const inside = { ...wet, devices: { ...wet.devices, "balcony/clothesline": { state: { position: "in" }, at: "t" } } };

  test("raining with it out: room, row and plan icon are flagged", () => {
    const html = renderToString(<RoomPanel view={wet} room="balcony" />);
    expect(html).toContain("Đang mưa, đồ phơi sẽ bị ướt");
    expect(html).toContain("Cần chú ý");
    expect(renderToString(<HouseMap view={wet} />)).toContain("mk warn");
  });

  test("no note once the rain stops or it is pulled in", () => {
    for (const view of [dry, inside]) {
      expect(renderToString(<RoomPanel view={view} room="balcony" />)).not.toContain("đồ phơi sẽ bị ướt");
      expect(renderToString(<HouseMap view={view} />)).not.toContain("mk warn");
    }
  });
});
