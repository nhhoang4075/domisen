import { afterEach, describe, expect, test } from "bun:test";
import type { Server } from "bun";
import { bucketSecondsFor, createHttpServer, fixedRuleRoutes, modeRoutes } from "../src/http.ts";
import { HomeModes } from "../src/services/modes.ts";
import { FixedRules } from "../src/services/fixedRules.ts";
import type { ServerMessage } from "../src/core/types.ts";
import { flush, setup } from "./helpers.ts";

let server: Server<undefined> | undefined;
afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

function start() {
  const ctx = setup();
  const rules = new FixedRules({ ...ctx, timers: ctx.clock });
  const modes = new HomeModes({ ...ctx, timers: ctx.clock });
  server = createHttpServer({
    domisen: ctx.domisen,
    store: ctx.store,
    broker: ctx.broker,
    port: 0,
    routes: { ...fixedRuleRoutes(rules), ...modeRoutes(modes, ctx.store) },
  });
  const url = (path: string) => new URL(path, server!.url).toString();
  return { ...ctx, url };
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("REST", () => {
  test("GET /api/health và /api/devices", async () => {
    const { url } = start();
    expect(await (await fetch(url("/api/health"))).json()).toEqual({ ok: true, broker: true });
    const devices = (await (await fetch(url("/api/devices"))).json()) as { devices: { id: string }[] };
    expect(devices.devices.map((d) => d.id)).toContain("living/ceiling-light");
  });

  test("GET /api/state trả trạng thái hiện tại", async () => {
    const { url, broker } = start();
    broker.receive("domisen/living/fan/state", { on: true, level: 40 });
    await flush();
    const state = (await (await fetch(url("/api/state"))).json()) as { devices: Record<string, { state: unknown }> };
    expect(state.devices["living/fan"]?.state).toEqual({ on: true, level: 40 });
  });

  test("POST lệnh hợp lệ: 202 và gửi xuống broker", async () => {
    const { url, broker } = start();
    const res = await post(url("/api/devices/entrance/door/cmd"), { position: "open" });
    expect(res.status).toBe(202);
    expect(broker.sentTo("domisen/entrance/door/cmd")).toEqual([{ position: "open" }]);
  });

  test("POST lệnh sai: 400 kèm lỗi tiếng Việt; JSON hỏng: 400; mất broker: 503", async () => {
    const { url, broker } = start();
    const bad = await post(url("/api/devices/living/fan/cmd"), { level: 200 });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "level phải là số nguyên từ 0 đến 100" });
    expect((await post(url("/api/devices/living/fan/cmd"), "{oops")).status).toBe(400);
    broker.isConnected = false;
    expect((await post(url("/api/devices/living/fan/cmd"), { on: true })).status).toBe(503);
  });

  test("GET /api/events và kiểm tra tham số", async () => {
    const { url, domisen } = start();
    await domisen.sendCommand("living/fan", { on: true }, "web");
    const events = (await (await fetch(url("/api/events?limit=10"))).json()) as { message: string }[];
    expect(events.map((e) => e.message)).toEqual(["Web: Quạt phòng khách: bật"]);
    expect((await fetch(url("/api/events?limit=0"))).status).toBe(400);
    expect((await fetch(url("/api/climate/history?minutes=abc"))).status).toBe(400);
  });

  test("đường dẫn API không có: 404", async () => {
    const { url } = start();
    expect((await fetch(url("/api/khong-co"))).status).toBe(404);
  });

  test("biểu đồ có khoảng 360 điểm, tối thiểu 10 giây một điểm", () => {
    expect(bucketSecondsFor(60)).toBe(10);
    expect(bucketSecondsFor(24 * 60)).toBe(240);
  });
});

describe("cài đặt luật", () => {
  test("GET xem, PUT đổi một phần, PUT sai thì 400", async () => {
    const { url } = start();
    const get = (await (await fetch(url("/api/settings/rules"))).json()) as { autoFan: { onAtOrAbove: number } };
    expect(get.autoFan.onAtOrAbove).toBe(30);
    const put = await fetch(url("/api/settings/rules"), { method: "PUT", body: JSON.stringify({ autoFan: { onAtOrAbove: 31 } }) });
    expect(((await put.json()) as { autoFan: { onAtOrAbove: number } }).autoFan.onAtOrAbove).toBe(31);
    const bad = await fetch(url("/api/settings/rules"), { method: "PUT", body: JSON.stringify({ autoFan: { offBelow: 40 } }) });
    expect(bad.status).toBe(400);
  });
});

describe("chế độ, thẻ, giả lập gas", () => {
  test("POST /api/mode đổi chế độ; chế độ lạ thì 400", async () => {
    const { url, broker } = start();
    expect((await post(url("/api/mode"), { mode: "sleep" })).status).toBe(202);
    expect(broker.sentTo("domisen/mode/state")).toEqual([{ mode: "sleep" }]);
    expect(((await (await fetch(url("/api/mode"))).json()) as { mode: string }).mode).toBe("sleep");
    expect((await post(url("/api/mode"), { mode: "party" })).status).toBe(400);
  });

  test("thêm, liệt kê, xóa thẻ; uid sai thì 400", async () => {
    const { url } = start();
    expect((await post(url("/api/cards"), { uid: "a3f2197c", name: "Hoàng" })).status).toBe(201);
    const list = (await (await fetch(url("/api/cards"))).json()) as { cards: { uid: string }[] };
    expect(list.cards.map((c) => c.uid)).toEqual(["A3F2197C"]);
    expect((await post(url("/api/cards"), { uid: "xyz", name: "a" })).status).toBe(400);
    expect((await post(url("/api/cards"), { uid: "A3F2", name: "" })).status).toBe(400);
    expect((await fetch(url("/api/cards/A3F2197C"), { method: "DELETE" })).status).toBe(200);
    expect((await fetch(url("/api/cards/A3F2197C"), { method: "DELETE" })).status).toBe(404);
  });

  test("POST /api/demo/gas", async () => {
    const { url, broker } = start();
    expect((await post(url("/api/demo/gas"), { on: true })).status).toBe(202);
    expect(broker.sentTo("domisen/house/alarm/cmd")).toEqual([{ on: true }]);
    expect((await post(url("/api/demo/gas"), { on: "yes" })).status).toBe(400);
  });
});

describe("WebSocket /ws", () => {
  test("gửi snapshot khi mở, rồi đẩy thay đổi", async () => {
    const { url, broker } = start();
    broker.receive("domisen/living/ceiling-light/state", { on: false, level: 100 }, true);
    await flush();

    const ws = new WebSocket(url("/ws").replace("http", "ws"));
    const messages: ServerMessage[] = [];
    const got = (n: number) =>
      new Promise<void>((resolve) => {
        const check = () => (messages.length >= n ? resolve() : setTimeout(check, 5));
        check();
      });
    ws.onmessage = (e) => messages.push(JSON.parse(String(e.data)));
    await got(1);
    expect(messages[0]).toMatchObject({ type: "snapshot", devices: { "living/ceiling-light": { state: { on: false, level: 100 } } } });

    broker.receive("domisen/living/ceiling-light/state", { on: true, level: 100 });
    await got(2);
    expect(messages[1]).toMatchObject({ type: "device", deviceId: "living/ceiling-light", state: { on: true } });
    ws.close();
  });
});
