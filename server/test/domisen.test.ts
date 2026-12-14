import { describe, expect, test } from "bun:test";
import type { ServerMessage } from "../src/core/types.ts";
import { flush, setup } from "./helpers.ts";

describe("nhận state từ board", () => {
  test("cập nhật trạng thái, lưu số đo, đẩy xuống web", async () => {
    const { broker, store, domisen } = setup();
    const sent: ServerMessage[] = [];
    domisen.subscribe((m) => sent.push(m));

    broker.receive("domisen/living/climate/state", { temp: 27.5, humidity: 62 });
    await flush();

    expect(domisen.snapshot().devices["living/climate"]?.state).toEqual({ temp: 27.5, humidity: 62 });
    expect(store.readings).toHaveLength(1);
    expect(store.readings[0]).toMatchObject({ deviceId: "living/climate", state: { temp: 27.5, humidity: 62 } });
    expect(sent[0]).toMatchObject({ type: "device", deviceId: "living/climate", state: { temp: 27.5, humidity: 62 } });
  });

  test("tin retain lúc mới nối: biết trạng thái nhưng không lưu thành số đo mới", async () => {
    const { broker, store, domisen } = setup();
    broker.receive("domisen/living/ceiling-light/state", { on: true, level: 80 }, true);
    await flush();
    expect(domisen.snapshot().devices["living/ceiling-light"]?.state).toEqual({ on: true, level: 80 });
    expect(store.readings).toHaveLength(0);
  });

  test("bỏ qua state không phải JSON, thiết bị lạ, topic lệnh", async () => {
    const { broker, store, domisen } = setup();
    broker.receive("domisen/living/fan/state", "abc");
    broker.receive("domisen/garage/door/state", { on: true });
    broker.receive("domisen/living/fan/cmd", { on: true });
    await flush();
    expect(domisen.snapshot().devices).toEqual({});
    expect(store.readings).toHaveLength(0);
  });
});

describe("gas", () => {
  test("alarm bật thì ghi nhật ký mức báo động và có cảnh báo; tắt thì xóa cảnh báo", async () => {
    const { broker, store, domisen } = setup();
    broker.receive("domisen/kitchen/gas/state", { ppm_raw: 900, alarm: false });
    broker.receive("domisen/kitchen/gas/state", { ppm_raw: 1830, alarm: true });
    await flush();
    expect(store.events.map((e) => [e.kind, e.severity])).toEqual([["gas", "alarm"]]);
    expect(domisen.snapshot().alerts).toMatchObject([{ id: "gas", severity: "alarm" }]);

    broker.receive("domisen/kitchen/gas/state", { ppm_raw: 1830, alarm: true });
    await flush();
    expect(store.events).toHaveLength(1); // không ghi lặp khi alarm giữ nguyên

    broker.receive("domisen/kitchen/gas/state", { ppm_raw: 700, alarm: false });
    await flush();
    expect(store.events.map((e) => e.message)).toContain("Hết gas trong bếp");
    expect(domisen.snapshot().alerts).toEqual([]);
  });

  test("gas đang có lúc server mới nối (retain): có cảnh báo nhưng không ghi nhật ký mới", async () => {
    const { broker, store, domisen } = setup();
    broker.receive("domisen/kitchen/gas/state", { ppm_raw: 1830, alarm: true }, true);
    await flush();
    expect(domisen.snapshot().alerts).toHaveLength(1);
    expect(store.events).toHaveLength(0);
  });
});

describe("board", () => {
  test("offline thì cảnh báo và ghi nhật ký, online lại thì xóa", async () => {
    const { broker, store, domisen } = setup();
    broker.receive("domisen/node/guard/status", "online");
    broker.receive("domisen/node/guard/status", "offline");
    await flush();
    expect(domisen.snapshot().nodes.guard?.status).toBe("offline");
    expect(domisen.snapshot().alerts).toMatchObject([{ id: "node:guard", severity: "warning" }]);
    expect(store.events.map((e) => e.message)).toEqual(["Board guard đã kết nối", "Board guard mất kết nối"]);

    broker.receive("domisen/node/guard/status", "online");
    await flush();
    expect(domisen.snapshot().alerts).toEqual([]);
  });

  test("uptime cập nhật số giây và coi board là online", async () => {
    const { broker, domisen } = setup();
    broker.receive("domisen/node/comfort/uptime", "125");
    await flush();
    expect(domisen.snapshot().nodes.comfort).toMatchObject({ status: "online", uptime: 125 });
    expect(domisen.snapshot().nodes.guard?.status).toBe("unknown");
  });
});

describe("nhật ký cửa và lỗi", () => {
  test("cửa sổ, cửa chính đổi thì ghi nhật ký; lần đầu thì không", async () => {
    const { broker, store } = setup();
    broker.receive("domisen/bedroom/window/state", { open: false });
    broker.receive("domisen/bedroom/window/state", { open: true });
    broker.receive("domisen/entrance/door/state", { position: "closed" });
    broker.receive("domisen/entrance/door/state", { position: "open" });
    await flush();
    expect(store.events.map((e) => e.message)).toEqual(["Cửa sổ phòng ngủ mở", "Cửa chính mở"]);
  });

  test("board báo lỗi lệnh thì ghi nhật ký mức cảnh báo", async () => {
    const { broker, store } = setup();
    broker.receive("domisen/living/fan/error", { error: "level phải là số nguyên từ 0 đến 100" });
    await flush();
    expect(store.events[0]).toMatchObject({
      kind: "device-error",
      severity: "warning",
      message: "Quạt phòng khách báo lỗi: level phải là số nguyên từ 0 đến 100",
    });
  });
});

describe("gửi lệnh", () => {
  test("lệnh hợp lệ được gửi không retain và ghi nhật ký", async () => {
    const { broker, store, domisen } = setup();
    const result = await domisen.sendCommand("living/ceiling-light", { on: true, level: 80 }, "web");
    expect(result).toEqual({ ok: true, command: { on: true, level: 80 } });
    expect(broker.published).toEqual([{ topic: "domisen/living/ceiling-light/cmd", payload: '{"on":true,"level":80}', retain: false }]);
    expect(store.events[0]?.message).toBe("Web: Đèn trần: bật, mức 80%");
  });

  test("lệnh sai không gửi", async () => {
    const { broker, domisen } = setup();
    const result = await domisen.sendCommand("living/climate", { on: true }, "web");
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(broker.published).toEqual([]);
  });

  test("mất broker thì từ chối, không để lệnh xếp hàng", async () => {
    const { broker, domisen } = setup();
    broker.isConnected = false;
    const result = await domisen.sendCommand("living/fan", { on: true }, "web");
    expect(result).toMatchObject({ ok: false, reason: "offline" });
    expect(broker.published).toEqual([]);
  });
});

describe("broker", () => {
  test("mất broker thì có cảnh báo cho web, nối lại thì xóa", () => {
    const { broker, domisen } = setup();
    const sent: ServerMessage[] = [];
    domisen.subscribe((m) => sent.push(m));

    broker.setConnected(false);
    expect(domisen.snapshot().alerts).toMatchObject([{ id: "broker", severity: "warning" }]);
    expect(domisen.snapshot().alerts[0]?.message).toContain("mất kết nối broker");
    // Báo mất lần nữa (mqtt.js gửi cả "offline" lẫn "close") không đẩy thêm tin.
    broker.setConnected(false);
    expect(sent.filter((m) => m.type === "alerts")).toHaveLength(1);

    broker.setConnected(true);
    expect(domisen.snapshot().alerts).toEqual([]);
    expect(sent.filter((m) => m.type === "alerts")).toHaveLength(2);
  });
});
