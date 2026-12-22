import { alertPayload, testPayload } from "../src/core/push.ts";
import { afterEach, describe, expect, test } from "bun:test";
import { createECDH, randomBytes } from "node:crypto";
import type { Server } from "bun";
import * as webpush from "web-push";
import { FakePushSender } from "../src/adapters/memory.ts";
import { WebPushSender } from "../src/adapters/webpush.ts";
import { loadConfig } from "../src/config.ts";
import { checkSubscription, isPushEndpoint } from "../src/core/push.ts";
import type { PushSubscription } from "../src/core/types.ts";
import { createHttpServer, pushRoutes } from "../src/http.ts";
import { PushNotifier } from "../src/services/pushNotifier.ts";
import { flush, setup } from "./helpers.ts";

const b64url = (b: Buffer) => b.toString("base64url");
function subscription(endpoint = "https://fcm.googleapis.com/fcm/send/abc"): PushSubscription {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { endpoint, keys: { p256dh: b64url(ecdh.getPublicKey()), auth: b64url(randomBytes(16)) } };
}
const vapid = { ...webpush.generateVAPIDKeys(), subject: "mailto:nguoi-dung@example.org" };

describe("push service addresses", () => {
  test("accepts only https of Chrome, Firefox, Edge and Safari", () => {
    for (const ok of [
      "https://fcm.googleapis.com/fcm/send/x",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://wns2-par02p.notify.windows.com/w/?token=x",
      "https://web.push.apple.com/x",
    ]) {
      expect(isPushEndpoint(ok)).toBe(true);
    }
    for (const bad of [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://127.0.0.1/x",
      "https://localhost:8443/x",
      "https://evil.example.com/fcm.googleapis.com",
      "https://fcm.googleapis.com.evil.com/x",
      "https://fcm.googleapis.com:8443/x",
      "không phải địa chỉ",
    ]) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });

  test("checkSubscription: returns valid data, errors on missing keys or bad shape", () => {
    const sub = subscription();
    expect(checkSubscription({ ...sub, expirationTime: null })).toEqual({ ok: true, subscription: sub });
    expect(checkSubscription(null).ok).toBe(false);
    expect(checkSubscription({ endpoint: sub.endpoint }).ok).toBe(false);
    expect(checkSubscription({ ...sub, keys: { ...sub.keys, auth: "có dấu cách" } }).ok).toBe(false);
    expect(checkSubscription({ ...sub, keys: { p256dh: "", auth: sub.keys.auth } }).ok).toBe(false);
    expect(checkSubscription({ ...sub, endpoint: "https://127.0.0.1/x" }).ok).toBe(false);
  });
});

describe("PushNotifier", () => {
  async function start() {
    const ctx = setup();
    const sender = new FakePushSender();
    const sub = subscription();
    await ctx.store.savePushSubscription(sub);
    const notifier = new PushNotifier({ domisen: ctx.domisen, store: ctx.store, sender, log: ctx.log });
    notifier.start();
    const bodies = () => sender.sent.map((s) => JSON.parse(s.payload) as { title: string; body: string; tag: string });
    return { ...ctx, sender, sub, notifier, bodies };
  }

  test("a danger alert is sent once, raising it again does not resend", async () => {
    const { domisen, bodies, flushAll } = Object.assign(await start(), { flushAll: flush });
    domisen.setAlert("gas", { severity: "alarm", message: "Phát hiện gas trong bếp" });
    await flushAll();
    domisen.setAlert("gas", { severity: "alarm", message: "Phát hiện gas trong bếp, nồng độ tăng" });
    await flushAll();
    expect(bodies()).toEqual([{ title: "Domisen: báo động", body: "Phát hiện gas trong bếp", tag: expect.stringMatching(/^gas:/) }]);
  });

  test("normal alerts are not sent; a re-raised alert is sent again", async () => {
    const { domisen, bodies } = await start();
    domisen.setAlert("node:guard", { severity: "warning", message: "Board guard mất kết nối" });
    await flush();
    expect(bodies()).toEqual([]);
    domisen.setAlert("gas", { severity: "alarm", message: "gas" });
    await flush();
    domisen.setAlert("gas", null);
    await flush();
    domisen.setAlert("gas", { severity: "alarm", message: "gas lần hai" });
    await flush();
    expect(bodies().map((b) => b.body)).toEqual(["gas", "gas lần hai"]);
  });

  test("alerts present at startup are not sent again", async () => {
    const ctx = setup();
    ctx.domisen.setAlert("gas", { severity: "alarm", message: "gas" });
    const sender = new FakePushSender();
    await ctx.store.savePushSubscription(subscription());
    new PushNotifier({ domisen: ctx.domisen, store: ctx.store, sender, log: ctx.log }).start();
    ctx.domisen.setAlert("intrusion", { severity: "alarm", message: "Có người mở cửa sổ" });
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(JSON.parse(sender.sent[0]!.payload).tag).toStartWith("intrusion:");
  });

  test("unsubscribed devices are removed, temporary errors keep them", async () => {
    const { notifier, store, sender, sub } = await start();
    const other = subscription("https://fcm.googleapis.com/fcm/send/khac");
    await store.savePushSubscription(other);
    sender.gone.add(sub.endpoint);
    sender.fail.add(other.endpoint);
    expect(await notifier.broadcast({ title: "t", body: "b", tag: "x" })).toBe(0);
    expect((await store.listPushSubscriptions()).map((s) => s.endpoint)).toEqual([other.endpoint]);
  });

  test("broadcast returns the number delivered; stop ends listening", async () => {
    const { notifier, domisen, sender } = await start();
    expect(await notifier.broadcast({ title: "t", body: "b", tag: "x" })).toBe(1);
    notifier.stop();
    sender.sent.length = 0;
    domisen.setAlert("gas", { severity: "alarm", message: "gas" });
    await flush();
    expect(sender.sent).toEqual([]);
  });
});

describe("WebPushSender", () => {
  const sub = subscription();
  const make = (fn: (...a: never[]) => Promise<unknown>) => new WebPushSender(vapid, fn as never);

  test("delivers: ok", async () => {
    expect(await make(async () => ({ statusCode: 201 })).send(sub, "x")).toEqual({ ok: true });
  });
  test("404 or 410 from the push service: gone", async () => {
    for (const statusCode of [404, 410]) {
      const err = Object.assign(new Error(`Received unexpected response code ${statusCode}`), { statusCode });
      expect(await make(async () => Promise.reject(err)).send(sub, "x")).toMatchObject({ ok: false, gone: true });
    }
  });
  test("other errors (429, 500, network): not gone", async () => {
    const e429 = Object.assign(new Error("quá tải"), { statusCode: 429 });
    expect(await make(async () => Promise.reject(e429)).send(sub, "x")).toMatchObject({ ok: false, gone: false });
    expect(await make(async () => Promise.reject(new Error("ECONNREFUSED"))).send(sub, "x")).toMatchObject({ ok: false, gone: false, error: "ECONNREFUSED" });
  });
  test("bad VAPID keys or subject throw on construction", () => {
    expect(() => new WebPushSender({ ...vapid, subject: "không phải url" })).toThrow();
    expect(() => new WebPushSender({ ...vapid, publicKey: "sai" })).toThrow();
  });
  test("runs on Bun: encrypts and signs for a real subscription", () => {
    const d = webpush.generateRequestDetails(sub, JSON.stringify({ title: "t" }), { TTL: 60 });
    expect(d.endpoint).toBe(sub.endpoint);
    expect(d.method).toBe("POST");
    expect(String(d.headers["Content-Encoding"])).toBe("aes128gcm");
    expect(String(d.headers.Authorization)).toStartWith("vapid t=");
    expect(d.body!.length).toBeGreaterThan(20);
  });
});

describe("VAPID settings", () => {
  const base = { MQTT_URL: "mqtt://x", MQTT_USERNAME: "u", MQTT_PASSWORD: "p", DATABASE_URL: "postgres://x" };
  test("off when all empty, read when all set, stops naming what is missing", () => {
    expect(loadConfig(base).vapid).toBeUndefined();
    expect(loadConfig({ ...base, VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b", VAPID_SUBJECT: "mailto:x@example.org" }).vapid).toEqual({
      publicKey: "a",
      privateKey: "b",
      subject: "mailto:x@example.org",
    });
    expect(() => loadConfig({ ...base, VAPID_PUBLIC_KEY: "a" })).toThrow("VAPID_PRIVATE_KEY, VAPID_SUBJECT");
  });
});

let server: Server<undefined> | undefined;
afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

function startHttp(enabled: boolean) {
  const ctx = setup();
  const sender = new FakePushSender();
  const notifier = new PushNotifier({ domisen: ctx.domisen, store: ctx.store, sender, log: ctx.log });
  server = createHttpServer({
    domisen: ctx.domisen,
    store: ctx.store,
    broker: ctx.broker,
    port: 0,
    routes: pushRoutes(enabled ? { notifier, store: ctx.store, publicKey: "PUBLIC-KEY" } : undefined),
  });
  const url = (path: string) => new URL(path, server!.url).toString();
  const post = (path: string, body: unknown) =>
    fetch(url(path), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ...ctx, sender, url, post };
}

describe("push API", () => {
  test("not configured: /api/push/key returns 404 with a reason, other routes absent", async () => {
    const { url, post } = startHttp(false);
    const res = await fetch(url("/api/push/key"));
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: string }).error).toContain("VAPID");
    expect((await post("/api/push/subscribe", {})).status).toBe(404);
  });

  test("subscribe, send a test, unsubscribe", async () => {
    const { url, post, store, sender } = startHttp(true);
    expect(await (await fetch(url("/api/push/key"))).json()).toEqual({ publicKey: "PUBLIC-KEY" });

    const sub = subscription();
    expect((await post("/api/push/subscribe", sub)).status).toBe(201);
    expect(await store.listPushSubscriptions()).toEqual([sub]);
    expect((await post("/api/push/subscribe", sub)).status).toBe(201);
    expect(await store.listPushSubscriptions()).toHaveLength(1);

    const test = (await (await post("/api/push/test", {})).json()) as { delivered: number };
    expect(test.delivered).toBe(1);
    expect(JSON.parse(sender.sent[0]!.payload).tag).toStartWith("test:");

    expect(await (await post("/api/push/unsubscribe", { endpoint: sub.endpoint })).json()).toEqual({ ok: true, removed: true });
    expect(await (await post("/api/push/unsubscribe", { endpoint: sub.endpoint })).json()).toEqual({ ok: true, removed: false });
    expect(await store.listPushSubscriptions()).toEqual([]);
  });

  test("bad subscription: 400, nothing saved", async () => {
    const { post, store } = startHttp(true);
    const res = await post("/api/push/subscribe", { ...subscription(), endpoint: "https://127.0.0.1/x" });
    expect(res.status).toBe(400);
    expect(await store.listPushSubscriptions()).toEqual([]);
    expect((await post("/api/push/unsubscribe", { endpoint: 5 })).status).toBe(400);
  });
});

describe("notification tags", () => {
  test("a repeat of the same alarm gets its own tag, so it is shown again", () => {
    const alert = { id: "gas", severity: "alarm" as const, message: "m", since: "2026-12-22T09:00:00.000Z" };
    expect(alertPayload(alert).tag).not.toBe(alertPayload({ ...alert, since: "2026-12-22T10:00:00.000Z" }).tag);
    expect(testPayload(new Date(1)).tag).not.toBe(testPayload(new Date(2)).tag);
  });
});
