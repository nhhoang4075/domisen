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

describe("ô Đang xảy ra", () => {
  test("bình thường thì nói nhà bình thường và chế độ", () => {
    expect(summaryLine(calm)).toEqual({ tone: "good", text: "Mọi thứ bình thường" });
  });

  test("báo động thắng mất kết nối, mất kết nối thắng chú ý", () => {
    const alert = (severity: "alarm" | "warning", message: string) => ({ id: message, severity, message, since: "t" }) as HouseView["alerts"][number];
    const down = { ...calm, nodes: { guard: online } };
    expect(summaryLine({ ...down, alerts: [alert("alarm", "Có gas")] })).toEqual({ tone: "alarm", text: "Có gas", since: "t" });
    expect(summaryLine({ ...down, alerts: [alert("warning", "Cửa sổ mở")] }).text).toBe("Bo mạch tiện nghi mất kết nối");
    expect(summaryLine({ ...calm, alerts: [alert("warning", "Cửa sổ mở")] })).toEqual({ tone: "warning", text: "Cửa sổ mở", since: "t" });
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
    expect(html).toContain("mk warn");
    const card = renderToString(<DeviceCard device={findDevice("bedroom/window")!} snapshot={view.devices["bedroom/window"]} online />);
    expect(card).toContain("dev warning");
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
    expect(roomSummary(living, calm)).toEqual({ tone: "idle", text: "Tắt hết" });
    const lit = { ...calm, devices: { "living/ceiling-light": { state: { on: true, level: 80 }, at: "t" }, "living/fan": { state: { on: true, level: 50 }, at: "t" } } };
    expect(roomSummary(living, lit)).toEqual({ tone: "active", text: "2 đang chạy" });
    const bedroom = DEVICES.filter((d) => d.id.startsWith("bedroom/"));
    expect(roomSummary(bedroom, { ...calm, devices: { "bedroom/window": { state: { open: true }, at: "t" } } })).toEqual({ tone: "warning", text: "Cần chú ý" });
    const kitchen = DEVICES.filter((d) => d.id.startsWith("kitchen/"));
    expect(roomSummary(kitchen, { ...calm, devices: { "kitchen/gas": { state: { alarm: true }, at: "t" } } })?.tone).toBe("alarm");
  });

  test("phòng chỉ có cảm biến thì không có nhãn tóm tắt", () => {
    const sensors = DEVICES.filter((d) => ["living/climate", "living/light-sensor", "living/wall-button"].includes(d.id));
    expect(roomSummary(sensors, calm)).toBeNull();
  });

  test("bảng phòng liệt kê thiết bị của phòng đang chọn", () => {
    const html = renderToString(<RoomPanel view={calm} room="kitchen" />);
    expect(html).toContain("Bếp");
    expect(html).toContain('aria-label="Cảm biến gas"');
    expect(html).not.toContain("Đèn trần");
  });

  test("bo mạch của phòng mất kết nối: nói một lần ở đầu bảng, không lặp ở từng thiết bị", () => {
    const down = { ...calm, nodes: { guard: online, comfort: { status: "offline" } as HouseView["nodes"][string] }, devices: { "living/fan": { state: { on: true, level: 50 }, at: "t" }, "living/climate": { state: { temp: 29, humidity: 60 }, at: "t" } } };
    const html = renderToString(<RoomPanel view={down} room="living" />);
    expect(html.match(/mất kết nối/gi)?.length).toBe(2); // một dòng giải thích + nhãn "Mất kết nối" ở tiêu đề
    expect(html).toContain("Bo mạch Tiện nghi mất kết nối");
    expect(html).not.toContain("board");
    expect(html).toContain("Không có tín hiệu");
  });

  test("nhãn phòng khi mất kết nối: báo động vẫn nổi hơn", () => {
    expect(offlineSummary([], { tone: "idle", text: "Tắt hết" })).toEqual({ tone: "idle", text: "Tắt hết" });
    expect(offlineSummary(["comfort"], { tone: "idle", text: "Tắt hết" })).toEqual({ tone: "warning", text: "Mất kết nối" });
    expect(offlineSummary(["comfort"], null)).toEqual({ tone: "warning", text: "Mất kết nối" });
    expect(offlineSummary(["guard"], { tone: "alarm", text: "Báo động" })?.text).toBe("Báo động");
    expect(offlineText(["guard", "comfort"])).toBe("Bo mạch An ninh, Tiện nghi mất kết nối");
  });

  test("viên trạng thái nói câu tóm tắt", () => {
    expect(renderToString(<StatusPill view={calm} />)).toContain("Mọi thứ bình thường");
  });
});

describe("ai về lúc nào", () => {
  const card = (id: number, at: string, name: string | null, severity: HouseEvent["severity"] = "info"): HouseEvent =>
    ({ id, at, kind: "card", severity, message: name ? `Quẹt thẻ đã đăng ký "${name}" ở cửa` : "Quẹt thẻ lạ ở cửa", data: name ? { uid: "X", name } : { uid: "X" } }) as HouseEvent;

  test("lấy lần quẹt thẻ đã đăng ký gần nhất, bỏ thẻ lạ", () => {
    const events = [card(3, "2026-12-22T12:00:00Z", null, "warning"), card(2, "2026-12-22T11:00:00Z", "Thẻ của Biên"), card(1, "2026-12-22T10:00:00Z", "Thẻ của Hoàng")];
    expect(lastArrival(events)).toEqual({ name: "Biên", at: "2026-12-22T11:00:00Z" });
    expect(lastArrival([events[0]!])).toBeNull();
  });

  test("nhật ký cũ chưa có tên trong data thì đọc từ câu nhật ký", () => {
    const old = { ...card(1, "2026-12-22T10:00:00Z", "Thẻ Hoàng"), data: null } as HouseEvent;
    expect(lastArrival([old])?.name).toBe("Hoàng");
  });

  test("bỏ chữ Thẻ của khỏi tên người", () => {
    expect(personOf("Thẻ của Hoàng")).toBe("Hoàng");
    expect(personOf("Thẻ Biên")).toBe("Biên");
    expect(personOf("Chìa khóa nhà")).toBe("Chìa khóa nhà");
  });

  test("giờ về: hôm nay chỉ hiện giờ, hôm khác kèm ngày", () => {
    const now = new Date(2026, 11, 22, 20, 0);
    expect(arrivalTime(new Date(2026, 11, 22, 19, 5).toISOString(), now)).toBe("19:05");
    expect(arrivalTime(new Date(2026, 11, 21, 19, 5).toISOString(), now)).toBe("19:05 21/12");
  });

  test("hàng chip hiện người về cùng nhiệt độ và độ ẩm", () => {
    const view = { ...calm, events: [card(1, new Date().toISOString(), "Thẻ của Hoàng")], devices: { "living/climate": { state: { temp: 28.1, humidity: 59 }, at: "t" } } };
    const html = renderToString(<Chips view={view} />).replaceAll("<!-- -->", "");
    expect(html).toContain("Hoàng về lúc");
    expect(html).toContain("28.1°C");
    expect(html).toContain("59%");
  });
});

describe("giàn phơi ngoài trời mưa", () => {
  const wet = { ...calm, devices: { "balcony/rain": { state: { raining: true }, at: "t" }, "balcony/clothesline": { state: { position: "out" }, at: "t" } } };
  const dry = { ...wet, devices: { ...wet.devices, "balcony/rain": { state: { raining: false }, at: "t" } } };
  const inside = { ...wet, devices: { ...wet.devices, "balcony/clothesline": { state: { position: "in" }, at: "t" } } };

  test("đang mưa mà giàn phơi ở ngoài: phòng cần chú ý, dòng giàn phơi có lưu ý, biểu tượng trên mặt bằng cam", () => {
    const html = renderToString(<RoomPanel view={wet} room="balcony" />);
    expect(html).toContain("Đang mưa, đồ phơi sẽ bị ướt");
    expect(html).toContain("Cần chú ý");
    expect(renderToString(<HouseMap view={wet} />)).toContain("mk warn");
  });

  test("tạnh mưa hoặc giàn phơi đã thu vào thì không có lưu ý", () => {
    for (const view of [dry, inside]) {
      expect(renderToString(<RoomPanel view={view} room="balcony" />)).not.toContain("đồ phơi sẽ bị ướt");
      expect(renderToString(<HouseMap view={view} />)).not.toContain("mk warn");
    }
  });
});
