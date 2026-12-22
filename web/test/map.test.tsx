import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EventLog, matches } from "../src/components/EventLog.tsx";
import { HouseMap, lookOf, MARKERS, markerStyle, swipeKey, tapCommand } from "../src/components/HouseMap.tsx";
import { RulesEditor } from "../src/components/RulesEditor.tsx";
import { EMPTY_VIEW } from "../src/houseState.ts";
import { iconOf } from "../src/look.ts";
import { DEVICES, findDevice, type HouseEvent } from "../src/shared.ts";

const dev = (id: string) => findDevice(id)!;

describe("floor plan", () => {
  test("every device has a position", () => {
    expect(DEVICES.filter((d) => !MARKERS[d.id]).map((d) => d.id)).toEqual([]);
  });

  test("clicking: lights toggle, door and clothesline move, sensors send nothing", () => {
    expect(tapCommand(dev("living/ceiling-light"), { on: true, level: 80 })).toEqual({ on: false });
    expect(tapCommand(dev("living/fan"), undefined)).toEqual({ on: true });
    expect(tapCommand(dev("entrance/door"), { position: "closed" })).toEqual({ position: "open" });
    expect(tapCommand(dev("entrance/door"), { position: "open" })).toEqual({ position: "closed" });
    expect(tapCommand(dev("balcony/clothesline"), { position: "out" })).toEqual({ position: "in" });
    expect(tapCommand(dev("kitchen/gas"), { alarm: true })).toBeNull();
    expect(tapCommand(dev("entrance/display"), { text: "" })).toBeNull();
  });

  test("colours: running, danger, no data", () => {
    expect(lookOf(dev("living/ceiling-light"), { on: true })).toBe("active");
    expect(lookOf(dev("kitchen/gas"), { alarm: true })).toBe("alarm");
    expect(lookOf(dev("house/alarm"), { on: true })).toBe("alarm");
    expect(lookOf(dev("living/wall-button"), { pressed: false })).toBe("idle");
    expect(lookOf(dev("balcony/rain"), undefined)).toBe("unknown");
  });

  test("renders with a readable label per device", () => {
    const html = renderToString(<HouseMap view={{ ...EMPTY_VIEW, devices: { "living/climate": { state: { temp: 29, humidity: 60 }, at: "t" } } }} />);
    expect(html).toContain("4. Nhiệt độ, độ ẩm: 29°C, 60%");
    expect(html).toContain(">Phòng khách<");
  });

  test("motion follows the state: speed by level, rain, moved clothesline", () => {
    expect(markerStyle(dev("living/fan"), { on: true, level: 100 })).toMatchObject({ "--spin": "0.60s" });
    expect(markerStyle(dev("living/fan"), { on: true, level: 40 })).toMatchObject({ "--spin": "1.50s" });
    const view = {
      ...EMPTY_VIEW,
      devices: {
        "balcony/rain": { state: { raining: true }, at: "t" },
        "balcony/clothesline": { state: { position: "out" }, at: "t" },
      },
    };
    const html = renderToString(<HouseMap view={view} />);
    expect(html).toContain('class="rain"');
    expect(html).toContain("translateX(22px)");
    expect(renderToString(<HouseMap view={EMPTY_VIEW} />)).not.toContain('class="rain"');
  });

  test("card reader, display and touch button replay on events only", () => {
    const snap = (state: Record<string, unknown>, at = "t1") => ({ state, at });
    expect(swipeKey(dev("entrance/card-reader"), snap({ uid: "04A2" }))).not.toBe(swipeKey(dev("entrance/card-reader"), snap({ uid: "04A2" }, "t2")));
    expect(swipeKey(dev("entrance/card-reader"), snap({}))).toBeUndefined();
    expect(swipeKey(dev("entrance/display"), snap({ text: "Về nhà" }))).toBe("Về nhà");
    expect(swipeKey(dev("living/climate"), snap({ temp: 29 }))).toBeUndefined();
    expect(swipeKey(dev("living/wall-button"), snap({ pressed: true }))).toBe("t1");
    expect(swipeKey(dev("living/wall-button"), snap({ pressed: false }))).toBeUndefined();
  });

  test("an open door and a dark room have their own icons", () => {
    expect(iconOf("entrance/door", { position: "open" })).toBe("entrance/door-open");
    expect(iconOf("entrance/door", { position: "closed" })).toBe("entrance/door");
    expect(iconOf("living/fan", undefined)).toBe("living/fan");
    expect(iconOf("living/light-sensor", { dark: true })).toBe("moon");
    expect(iconOf("living/light-sensor", { dark: false })).toBe("living/light-sensor");
  });

  test("two-state sensors use their own words: window, touch button, rain", () => {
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

describe("log and rules", () => {
  const e = (id: number, kind: string, severity: HouseEvent["severity"]): HouseEvent => ({ id, at: "2026-12-14T10:00:00Z", kind, severity, deviceId: null, message: `m${id}`, data: null });

  test("log filter", () => {
    expect(matches(e(1, "gas", "alarm"), "important")).toBe(true);
    expect(matches(e(2, "command", "info"), "important")).toBe(false);
    expect(matches(e(3, "rule-notify", "info"), "rule")).toBe(true);
    expect(renderToString(<EventLog live={[e(1, "gas", "alarm")]} />)).toContain("m1");
  });

  test("the rule editor renders", () => {
    const html = renderToString(<RulesEditor />);
    expect(html).toContain("Thêm luật");
    expect(html).toContain("Của bạn");
    expect(html).toContain("Có sẵn");
  });
});
