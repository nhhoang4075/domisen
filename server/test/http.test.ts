import { afterEach, describe, expect, test } from "bun:test";
import type { Server } from "bun";
import { bucketSecondsFor, createHttpServer, fixedRuleRoutes, modeRoutes, userRuleRoutes } from "../src/http.ts";
import { UserRules } from "../src/services/userRules.ts";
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
  const rules = new FixedRules({ ...ctx });
  const modes = new HomeModes({ ...ctx, timers: ctx.clock });
  const userRules = new UserRules({ ...ctx, timers: ctx.clock, setMode: (m) => modes.setMode(m, "rule") });
  server = createHttpServer({
    domisen: ctx.domisen,
    store: ctx.store,
    broker: ctx.broker,
    port: 0,
    routes: { ...fixedRuleRoutes(rules), ...modeRoutes(modes, ctx.store), ...userRuleRoutes(userRules) },
  });
  const url = (path: string) => new URL(path, server!.url).toString();
  return { ...ctx, url, modes };
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("REST", () => {
  test("GET /api/health and /api/devices", async () => {
    const { url } = start();
    expect(await (await fetch(url("/api/health"))).json()).toEqual({ ok: true, broker: true });
    const devices = (await (await fetch(url("/api/devices"))).json()) as { devices: { id: string }[] };
    expect(devices.devices.map((d) => d.id)).toContain("living/ceiling-light");
  });

  test("GET /api/state returns the current state", async () => {
    const { url, broker } = start();
    broker.receive("domisen/living/fan/state", { on: true, level: 40 });
    await flush();
    const state = (await (await fetch(url("/api/state"))).json()) as { devices: Record<string, { state: unknown }> };
    expect(state.devices["living/fan"]?.state).toEqual({ on: true, level: 40 });
  });

  test("valid command POST: 202 and published to the broker", async () => {
    const { url, broker } = start();
    const res = await post(url("/api/devices/entrance/door/cmd"), { position: "open" });
    expect(res.status).toBe(202);
    expect(broker.sentTo("domisen/entrance/door/cmd")).toEqual([{ position: "open" }]);
  });

  test("bad command POST: 400 with a Vietnamese error; broken JSON: 400; no broker: 503", async () => {
    const { url, broker } = start();
    const bad = await post(url("/api/devices/living/fan/cmd"), { level: 200 });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "level phải là số nguyên từ 0 đến 100" });
    expect((await post(url("/api/devices/living/fan/cmd"), "{oops")).status).toBe(400);
    broker.isConnected = false;
    expect((await post(url("/api/devices/living/fan/cmd"), { on: true })).status).toBe(503);
  });

  test("GET /api/events checks its parameters", async () => {
    const { url, domisen } = start();
    await domisen.sendCommand("living/fan", { on: true }, "web");
    const events = (await (await fetch(url("/api/events?limit=10"))).json()) as { message: string }[];
    expect(events.map((e) => e.message)).toEqual(["Web: Quạt phòng khách: bật"]);
    expect((await fetch(url("/api/events?limit=0"))).status).toBe(400);
    expect((await fetch(url("/api/climate/history?minutes=abc"))).status).toBe(400);
  });

  test("GET /api/history accepts only allowed device and field pairs", async () => {
    const { url, domisen } = start();
    expect(await (await fetch(url("/api/history?device=kitchen/gas&field=ppm_raw&minutes=60"))).json()).toEqual([]);
    expect(await (await fetch(url("/api/history?device=balcony/rain&field=rain_raw&minutes=60"))).json()).toEqual([]);
    for (const q of ["", "?device=kitchen/gas", "?device=kitchen/gas&field=alarm", "?device=living/fan&field=level", "?device=kitchen/gas%27--&field=ppm_raw"]) {
      expect((await fetch(url(`/api/history${q}`))).status).toBe(400);
    }
    expect((await fetch(url("/api/history?device=kitchen/gas&field=ppm_raw&minutes=abc"))).status).toBe(400);
    void domisen;
  });

  test("unknown API path: 404", async () => {
    const { url } = start();
    expect((await fetch(url("/api/khong-co"))).status).toBe(404);
  });

  test("charts have about 360 points, at least 10 seconds each", () => {
    expect(bucketSecondsFor(60)).toBe(10);
    expect(bucketSecondsFor(24 * 60)).toBe(240);
  });
});

describe("rule settings", () => {
  test("GET reads, PUT patches, bad PUT gives 400", async () => {
    const { url } = start();
    const get = (await (await fetch(url("/api/settings/rules"))).json()) as { autoFan: { onAtOrAbove: number } };
    expect(get.autoFan.onAtOrAbove).toBe(30);
    const put = await fetch(url("/api/settings/rules"), { method: "PUT", body: JSON.stringify({ autoFan: { onAtOrAbove: 31 } }) });
    expect(((await put.json()) as { autoFan: { onAtOrAbove: number } }).autoFan.onAtOrAbove).toBe(31);
    const bad = await fetch(url("/api/settings/rules"), { method: "PUT", body: JSON.stringify({ autoFan: { offBelow: 40 } }) });
    expect(bad.status).toBe(400);
  });
});

describe("modes, cards, gas simulation", () => {
  test("POST /api/mode changes the mode; unknown mode gives 400", async () => {
    const { url, broker } = start();
    expect((await post(url("/api/mode"), { mode: "sleep" })).status).toBe(202);
    expect(broker.sentTo("domisen/mode/state")).toEqual([{ mode: "sleep" }]);
    expect(((await (await fetch(url("/api/mode"))).json()) as { mode: string }).mode).toBe("sleep");
    expect((await post(url("/api/mode"), { mode: "party" })).status).toBe(400);
  });

  test("an unknown card stops being unknown once registered", async () => {
    const ctx = start();
    ctx.domisen.use(ctx.modes);
    const read = async () => (await (await fetch(ctx.url("/api/cards"))).json()) as { lastUnknown: { uid: string } | null };
    expect((await read()).lastUnknown).toBeNull();
    ctx.broker.receive("domisen/entrance/card-reader/state", { uid: "319A0F16" });
    await flush();
    expect((await read()).lastUnknown?.uid).toBe("319A0F16");
    await post(ctx.url("/api/cards"), { uid: "319a0f16", name: "Hoàng" });
    expect((await read()).lastUnknown).toBeNull();
  });

  test("add, list and delete cards; bad uid gives 400", async () => {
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

describe("user rules", () => {
  const rule = {
    name: "Nóng bật quạt",
    conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 }],
    actions: [{ type: "command", deviceId: "living/fan", command: { on: true } }],
  };
  const put = (url: string, body: unknown) =>
    fetch(url, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  test("create, list, edit, delete", async () => {
    const { url } = start();
    const created = await post(url("/api/rules"), rule);
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: number };
    const list = (await (await fetch(url("/api/rules"))).json()) as { rules: { id: number; enabled: boolean }[] };
    expect(list.rules).toEqual([expect.objectContaining({ id, enabled: true })]);
    const changed = await put(url(`/api/rules/${id}`), { ...rule, enabled: false });
    expect(((await changed.json()) as { enabled: boolean }).enabled).toBe(false);
    expect((await put(url("/api/rules/999"), rule)).status).toBe(404);
    expect((await put(url("/api/rules/abc"), rule)).status).toBe(404);
    expect((await fetch(url(`/api/rules/${id}`), { method: "DELETE" })).status).toBe(200);
    expect((await fetch(url(`/api/rules/${id}`), { method: "DELETE" })).status).toBe(404);
  });

  test("bad rule: 400 with a reason", async () => {
    const { url } = start();
    const res = await post(url("/api/rules"), { ...rule, actions: [] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "cần từ 1 đến 5 việc" });
  });

  test("GET /api/rules/fields: devices and fields usable in conditions", async () => {
    const { url } = start();
    const body = (await (await fetch(url("/api/rules/fields"))).json()) as { devices: { deviceId: string; fields: object }[] };
    expect(body.devices.find((d) => d.deviceId === "living/climate")?.fields).toEqual({ temp: "number", humidity: "number" });
    expect(body.devices.find((d) => d.deviceId === "living/wall-button")?.fields).toEqual({ pressed: "boolean" });
    expect(body.devices.some((d) => d.deviceId === "entrance/card-reader")).toBe(false);
  });
});

describe("WebSocket /ws", () => {
  test("sends a snapshot on open, then pushes changes", async () => {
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
