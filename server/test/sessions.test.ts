import { createHmac } from "node:crypto";
import { afterEach, describe, expect, test } from "bun:test";
import { Access } from "../src/core/access.ts";
import { deviceName } from "../src/core/sessions.ts";
import { auditor, createHttpServer, modeRoutes, type HttpServer } from "../src/http.ts";
import { HomeModes } from "../src/services/modes.ts";
import { Sessions } from "../src/services/sessions.ts";
import { flush, setup } from "./helpers.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const PHONE_KEY = "a".repeat(32);
const LAPTOP_KEY = "b".repeat(32);

let server: HttpServer | undefined;
afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

function start(pin: string | null = "1234") {
  const ctx = setup();
  const access = new Access(pin ?? undefined, ctx.clock);
  const sessions = new Sessions(ctx);
  const modes = new HomeModes({ ...ctx, timers: ctx.clock });
  const newDevices: string[] = [];
  const pinChanges: string[] = [];
  const told: string[] = [];
  server = createHttpServer({
    ...ctx,
    port: 0,
    access,
    sessions,
    routes: modeRoutes(modes, ctx.store, auditor(ctx.domisen)),
    onNewDevice: (s) => newDevices.push(s.name),
    onPinChanged: async (actor, recipients) => {
      pinChanges.push(actor.name);
      told.push(...recipients.map((r) => r.endpoint));
      await new Promise(() => {});
    },
  });
  const call = (path: string, options: { token?: string; method?: string; body?: unknown; agent?: string } = {}) =>
    fetch(new URL(path, server!.url), {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: {
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.agent ? { "user-agent": options.agent } : {}),
        "content-type": "application/json",
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  const signIn = async (device: string, agent: string, pinTyped = "1234") =>
    ((await (await call("/api/login", { body: { pin: pinTyped, device }, agent })).json()) as { token: string }).token;
  const messages = () => ctx.store.events.map((e) => e.message);
  return { ...ctx, access, sessions, call, signIn, messages, newDevices, pinChanges, told };
}

describe("device names", () => {
  test("system and browser from the user agent", () => {
    expect(deviceName(IPHONE)).toBe("iPhone, Safari");
    expect(deviceName(MAC_CHROME)).toBe("Mac, Chrome");
    expect(deviceName("curl/8.0")).toBe("Thiết bị lạ");
    expect(deviceName(null)).toBe("Thiết bị lạ");
  });
});

describe("sessions", () => {
  test("a device is announced once; signing in again from it is not new", async () => {
    const { signIn, sessions, newDevices, messages } = start();
    await signIn(PHONE_KEY, IPHONE);
    await signIn(PHONE_KEY, IPHONE);
    await signIn(LAPTOP_KEY, IPHONE);
    await flush();
    expect(sessions.list().map((s) => s.name).sort()).toEqual(["iPhone, Safari", "iPhone, Safari 2"]);
    expect(newDevices).toEqual(["iPhone, Safari", "iPhone, Safari 2"]);
    expect(messages().filter((m) => m.startsWith("Thiết bị mới đăng nhập"))).toHaveLength(2);
  });

  test("the log names the device, and says when it was voice", async () => {
    const { signIn, call, messages, store } = start();
    const token = await signIn(PHONE_KEY, IPHONE);
    await call("/api/devices/entrance/door/cmd", { token, body: { position: "open" } });
    await call("/api/devices/living/fan/cmd?via=voice", { token, body: { on: true } });
    await call("/api/mode?via=voice", { token, body: { mode: "guest" } });
    await flush();
    expect(messages()).toContain("iPhone, Safari: Cửa chính: mở");
    expect(messages()).toContain("iPhone, Safari (giọng nói): Quạt phòng khách: bật");
    expect(messages()).toContain("Chế độ Tiếp khách (từ iPhone, Safari, giọng nói)");
    const command = store.events.find((e) => e.message.startsWith("iPhone, Safari: Cửa"));
    expect((command?.data as { actor: { ip: string } }).actor.ip).toBeTruthy();
  });

  test("adding and removing a card is logged with the device", async () => {
    const { signIn, call, messages } = start();
    const token = await signIn(PHONE_KEY, IPHONE);
    await call("/api/cards", { token, body: { uid: "A3F2197C", name: "Khách" } });
    await call("/api/cards/A3F2197C", { token, method: "DELETE" });
    expect(messages()).toContain('iPhone, Safari: thêm thẻ "Khách" (A3F2197C)');
    expect(messages()).toContain('iPhone, Safari: xoá thẻ "Khách" (A3F2197C)');
  });

  test("a signed-out device loses access and its open socket", async () => {
    const { signIn, call, sessions, messages } = start();
    const phone = await signIn(PHONE_KEY, IPHONE);
    const laptop = await signIn(LAPTOP_KEY, MAC_CHROME);
    const ws = new WebSocket(new URL(`/ws?token=${phone}`, server!.url).toString().replace("http", "ws"));
    await new Promise((resolve) => (ws.onmessage = resolve));
    const closed = new Promise<number>((resolve) => (ws.onclose = (e) => resolve(e.code)));
    const id = sessions.list().find((s) => s.name === "iPhone, Safari")!.id;
    expect((await call(`/api/sessions/${id}`, { token: laptop, method: "DELETE" })).status).toBe(200);
    expect(await closed).toBe(4001);
    expect((await call("/api/state", { token: phone })).status).toBe(401);
    expect((await call("/api/state", { token: laptop })).status).toBe(200);
    expect(messages()).toContain('Mac, Chrome: đăng xuất thiết bị "iPhone, Safari"');
  });

  test("the list marks this device, hides the key hash and allows renaming", async () => {
    const { signIn, call } = start();
    const token = await signIn(PHONE_KEY, IPHONE);
    const list = (await (await call("/api/sessions", { token })).json()) as { sessions: { id: string; current: boolean; keyHash?: string }[] };
    expect(list.sessions).toHaveLength(1);
    expect(list.sessions[0]).toMatchObject({ current: true });
    expect(list.sessions[0]!.keyHash).toBeUndefined();
    const renamed = await call(`/api/sessions/${list.sessions[0]!.id}`, { token, method: "PUT", body: { name: "Điện thoại của tôi" } });
    expect(await renamed.json()).toMatchObject({ name: "Điện thoại của tôi" });
    expect((await call(`/api/sessions/${list.sessions[0]!.id}`, { token, method: "PUT", body: { name: " " } })).status).toBe(400);
  });

  test("saving what is already there changes nothing and is not logged", async () => {
    const { signIn, call, sessions, messages } = start();
    const token = await signIn(PHONE_KEY, IPHONE);
    const id = sessions.list()[0]!.id;
    expect((await call(`/api/sessions/${id}`, { token, method: "PUT", body: { name: " iPhone, Safari " } })).status).toBe(200);
    await call("/api/cards", { token, body: { uid: "A3F2197C", name: "Khách" } });
    await call("/api/cards", { token, body: { uid: "a3f2197c", name: "Khách" } });
    expect(messages().filter((m) => m.includes("đổi tên thiết bị"))).toEqual([]);
    expect(messages().filter((m) => m.includes("thêm thẻ"))).toHaveLength(1);
  });

  test("sessions survive a restart", async () => {
    const { signIn, store, clock, log } = start();
    await signIn(PHONE_KEY, IPHONE);
    const again = new Sessions({ store, clock, log });
    await again.load();
    expect(again.list().map((s) => s.name)).toEqual(["iPhone, Safari"]);
  });
});

describe("revoking", () => {
  const sub = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: "p", auth: "a" } });

  test("a session is cut off even when the store fails, and can be removed again", async () => {
    const { signIn, call, sessions, store } = start();
    const phone = await signIn(PHONE_KEY, IPHONE);
    const laptop = await signIn(LAPTOP_KEY, MAC_CHROME);
    const ws = new WebSocket(new URL(`/ws?token=${phone}`, server!.url).toString().replace("http", "ws"));
    await new Promise((resolve) => (ws.onmessage = resolve));
    const closed = new Promise<number>((resolve) => (ws.onclose = (e) => resolve(e.code)));
    const id = sessions.list().find((s) => s.name === "iPhone, Safari")!.id;
    expect(sessions.online(id)).toBe(true);
    const remove = store.removeSession.bind(store);
    store.removeSession = () => Promise.reject(new Error("database down"));
    expect((await call(`/api/sessions/${id}`, { token: laptop, method: "DELETE" })).status).toBe(500);
    expect(await closed).toBe(4001);
    expect((await call("/api/state", { token: phone })).status).toBe(401);
    store.removeSession = remove;
    expect((await call(`/api/sessions/${id}`, { token: laptop, method: "DELETE" })).status).toBe(200);
    expect(store.sessions.has(id)).toBe(false);
  });

  test("a PIN change removes every other subscription without waiting for the push service", async () => {
    const { signIn, call, sessions, store, told } = start();
    const phone = await signIn(PHONE_KEY, IPHONE);
    await signIn(LAPTOP_KEY, MAC_CHROME);
    const [mine, other] = ["iPhone, Safari", "Mac, Chrome"].map((n) => sessions.list().find((s) => s.name === n)!.id);
    await store.savePushSubscription(sub("mine"), mine);
    await store.savePushSubscription(sub("other"), other);
    await store.savePushSubscription(sub("old"));
    expect((await call("/api/pin", { token: phone, body: { current: "1234", next: "567890" } })).status).toBe(200);
    expect((await store.listPushSubscriptions()).map((s) => s.endpoint)).toEqual([sub("mine").endpoint]);
    expect(told).toHaveLength(3);
  });

  test("a sign-in that is revoked while being saved leaves no session behind", async () => {
    const { sessions, store } = start();
    const save = store.saveSession.bind(store);
    store.saveSession = async (session) => {
      await sessions.revoke(session.id);
      await save(session);
    };
    expect(await sessions.signIn(PHONE_KEY, IPHONE, "203.0.113.5")).toBeUndefined();
    expect(store.sessions.size).toBe(0);
    expect(sessions.list()).toEqual([]);
  });

  test("a PIN change says when an old device could not be removed", async () => {
    const { signIn, call, sessions, store } = start();
    const phone = await signIn(PHONE_KEY, IPHONE);
    const laptop = await signIn(LAPTOP_KEY, MAC_CHROME);
    store.removeSession = () => Promise.reject(new Error("database down"));
    const changed = await call("/api/pin", { token: phone, body: { current: "1234", next: "567890" } });
    expect(await changed.json()).toMatchObject({ complete: false });
    expect((await call("/api/state", { token: laptop })).status).toBe(401);
    expect(sessions.list()).toHaveLength(2);
  });

  test("the list says which devices have the app open", async () => {
    const { signIn, call } = start();
    const token = await signIn(PHONE_KEY, IPHONE);
    const online = async () => ((await (await call("/api/sessions", { token })).json()) as { sessions: { online: boolean }[] }).sessions[0]!.online;
    expect(await online()).toBe(false);
    const ws = new WebSocket(new URL(`/ws?token=${token}`, server!.url).toString().replace("http", "ws"));
    await new Promise((resolve) => (ws.onmessage = resolve));
    expect(await online()).toBe(true);
    ws.close();
  });
});

describe("changing the PIN in the app", () => {
  test("the token key cannot be rebuilt from what the database holds", () => {
    const { clock } = setup();
    const access = new Access("1234", clock);
    const record = access.record("567890");
    access.restore(record);
    const [expires, id] = access.issue("s1").split(".");
    const key = createHmac("sha256", "domisen-access").update(`${record.salt}.${record.hash}`).digest("hex");
    const forged = `${expires}.${id}.${createHmac("sha256", key).update(`${expires}.${id}`).digest("hex")}`;
    expect(access.sessionOf(forged)).toBeUndefined();
  });

  test("needs the current PIN, signs other devices out and keeps this one", async () => {
    const { signIn, call, sessions, pinChanges, messages } = start();
    const phone = await signIn(PHONE_KEY, IPHONE);
    const laptop = await signIn(LAPTOP_KEY, MAC_CHROME);
    expect((await call("/api/pin", { token: phone, body: { current: "0000", next: "567890" } })).status).toBe(403);
    expect((await call("/api/pin", { token: phone, body: { current: "1234", next: "12ab" } })).status).toBe(400);
    expect((await call("/api/pin", { token: phone, body: { current: "1234", next: "1234" } })).status).toBe(400);
    const res = await call("/api/pin", { token: phone, body: { current: "1234", next: "567890" } });
    expect(res.status).toBe(200);
    const { token } = (await res.json()) as { token: string };
    expect((await call("/api/state", { token })).status).toBe(200);
    expect((await call("/api/state", { token: phone })).status).toBe(401);
    expect((await call("/api/state", { token: laptop })).status).toBe(401);
    expect(sessions.list().map((s) => s.name)).toEqual(["iPhone, Safari"]);
    expect(pinChanges).toEqual(["iPhone, Safari"]);
    expect(messages()).toContain("iPhone, Safari: đổi PIN, đăng xuất các thiết bị khác");
    expect((await call("/api/login", { body: { pin: "1234", device: PHONE_KEY } })).status).toBe(401);
    expect((await call("/api/login", { body: { pin: "567890", device: PHONE_KEY } })).status).toBe(200);
  });

  test("the saved PIN holds after a restart, until ACCESS_PIN itself is changed", () => {
    const { clock } = setup();
    const record = new Access("1234", clock).record("567890");
    const restarted = new Access("1234", clock);
    expect(restarted.restore(record)).toBe(true);
    expect(restarted.matches("567890")).toBe(true);
    expect(restarted.matches("1234")).toBe(false);
    const reset = new Access("2468", clock);
    expect(reset.restore(record)).toBe(false);
    expect(reset.matches("2468")).toBe(true);
    expect(JSON.stringify(record)).not.toContain("567890");
  });

  test("without ACCESS_PIN there is no PIN to change", async () => {
    const { call } = start(null);
    expect((await call("/api/pin", { body: { current: "", next: "567890" } })).status).toBe(409);
  });
});

describe("commands that did not come from this server", () => {
  test("its own echo is silent; anything else on a cmd topic is a warning", async () => {
    const { domisen, broker, messages, store } = start();
    await domisen.sendCommand("entrance/door", { position: "open" }, "web");
    broker.receive("domisen/entrance/door/cmd", { position: "open" });
    broker.receive("domisen/entrance/door/cmd", { position: "open" });
    broker.receive("domisen/living/fan/cmd", { on: true }, true);
    await flush();
    expect(messages()).toEqual(["Web: Cửa chính: mở", "Nguồn ngoài (MQTT): Cửa chính: mở"]);
    expect(store.events[1]!.severity).toBe("warning");
  });

  test("touching the wall button is logged", async () => {
    const { broker, messages } = start();
    broker.receive("domisen/living/wall-button/state", { pressed: false });
    broker.receive("domisen/living/wall-button/state", { pressed: true });
    broker.receive("domisen/living/wall-button/state", { pressed: false });
    await flush();
    expect(messages()).toEqual(["Chạm nút trên tường ở phòng khách"]);
  });
});
