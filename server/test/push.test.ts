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
/** Dữ liệu đăng ký thật (khóa P-256 hợp lệ) như trình duyệt đưa, endpoint tùy chọn. */
function subscription(endpoint = "https://fcm.googleapis.com/fcm/send/abc"): PushSubscription {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { endpoint, keys: { p256dh: b64url(ecdh.getPublicKey()), auth: b64url(randomBytes(16)) } };
}
const vapid = { ...webpush.generateVAPIDKeys(), subject: "mailto:nguoi-dung@example.org" };

describe("địa chỉ dịch vụ push", () => {
  test("chỉ nhận https của Chrome, Firefox, Edge, Safari", () => {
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

  test("checkSubscription: hợp lệ trả đúng dữ liệu; thiếu khóa hoặc sai dạng thì lỗi", () => {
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

  test("cảnh báo nguy hiểm bật thì gửi một lần, bật tiếp không gửi lại", async () => {
    const { domisen, bodies, flushAll } = Object.assign(await start(), { flushAll: flush });
    domisen.setAlert("gas", { severity: "alarm", message: "Phát hiện gas trong bếp" });
    await flushAll();
    domisen.setAlert("gas", { severity: "alarm", message: "Phát hiện gas trong bếp, nồng độ tăng" });
    await flushAll();
    expect(bodies()).toEqual([{ title: "Domisen: báo động", body: "Phát hiện gas trong bếp", tag: "gas" }]);
  });

  test("cảnh báo mức thường không gửi; tắt rồi bật lại thì gửi lại", async () => {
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

  test("cảnh báo đã có lúc server khởi động không bị báo lại", async () => {
    const ctx = setup();
    ctx.domisen.setAlert("gas", { severity: "alarm", message: "gas" });
    const sender = new FakePushSender();
    await ctx.store.savePushSubscription(subscription());
    new PushNotifier({ domisen: ctx.domisen, store: ctx.store, sender, log: ctx.log }).start();
    ctx.domisen.setAlert("intrusion", { severity: "alarm", message: "Có người mở cửa sổ" });
    await flush();
    expect(sender.sent).toHaveLength(1);
    expect(JSON.parse(sender.sent[0]!.payload).tag).toBe("intrusion");
  });

  test("thiết bị đã hủy đăng ký (gone) bị xóa; lỗi tạm thời thì giữ lại", async () => {
    const { notifier, store, sender, sub } = await start();
    const other = subscription("https://fcm.googleapis.com/fcm/send/khac");
    await store.savePushSubscription(other);
    sender.gone.add(sub.endpoint);
    sender.fail.add(other.endpoint);
    expect(await notifier.broadcast({ title: "t", body: "b", tag: "x" })).toBe(0);
    expect((await store.listPushSubscriptions()).map((s) => s.endpoint)).toEqual([other.endpoint]);
  });

  test("broadcast trả số thiết bị nhận được; stop thì thôi nghe", async () => {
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

  test("gửi được: ok", async () => {
    expect(await make(async () => ({ statusCode: 201 })).send(sub, "x")).toEqual({ ok: true });
  });
  test("dịch vụ push trả 404 hoặc 410: gone", async () => {
    for (const statusCode of [404, 410]) {
      const err = Object.assign(new Error(`Received unexpected response code ${statusCode}`), { statusCode });
      expect(await make(async () => Promise.reject(err)).send(sub, "x")).toMatchObject({ ok: false, gone: true });
    }
  });
  test("lỗi khác (429, 500, mất mạng): không phải gone", async () => {
    const e429 = Object.assign(new Error("quá tải"), { statusCode: 429 });
    expect(await make(async () => Promise.reject(e429)).send(sub, "x")).toMatchObject({ ok: false, gone: false });
    expect(await make(async () => Promise.reject(new Error("ECONNREFUSED"))).send(sub, "x")).toMatchObject({ ok: false, gone: false, error: "ECONNREFUSED" });
  });
  test("khóa VAPID hoặc subject sai thì ném lỗi ngay lúc dựng", () => {
    expect(() => new WebPushSender({ ...vapid, subject: "không phải url" })).toThrow();
    expect(() => new WebPushSender({ ...vapid, publicKey: "sai" })).toThrow();
  });
  test("chạy được trên Bun: thư viện mã hóa nội dung và ký VAPID cho đăng ký thật", () => {
    const d = webpush.generateRequestDetails(sub, JSON.stringify({ title: "t" }), { TTL: 60 });
    expect(d.endpoint).toBe(sub.endpoint);
    expect(d.method).toBe("POST");
    expect(String(d.headers["Content-Encoding"])).toBe("aes128gcm");
    expect(String(d.headers.Authorization)).toStartWith("vapid t=");
    expect(d.body!.length).toBeGreaterThan(20);
  });
});

describe("cấu hình VAPID", () => {
  const base = { MQTT_URL: "mqtt://x", MQTT_USERNAME: "u", MQTT_PASSWORD: "p", DATABASE_URL: "postgres://x" };
  test("bỏ trống cả ba thì không bật; đủ ba thì đọc được; thiếu một thì dừng và nói thiếu gì", () => {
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

describe("API thông báo đẩy", () => {
  test("chưa cấu hình: /api/push/key trả 404 kèm lý do, các đường khác không có", async () => {
    const { url, post } = startHttp(false);
    const res = await fetch(url("/api/push/key"));
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: string }).error).toContain("VAPID");
    expect((await post("/api/push/subscribe", {})).status).toBe(404);
  });

  test("đăng ký, gửi thử, hủy đăng ký", async () => {
    const { url, post, store, sender } = startHttp(true);
    expect(await (await fetch(url("/api/push/key"))).json()).toEqual({ publicKey: "PUBLIC-KEY" });

    const sub = subscription();
    expect((await post("/api/push/subscribe", sub)).status).toBe(201);
    expect(await store.listPushSubscriptions()).toEqual([sub]);
    // Đăng ký lại cùng endpoint không tạo dòng thứ hai.
    expect((await post("/api/push/subscribe", sub)).status).toBe(201);
    expect(await store.listPushSubscriptions()).toHaveLength(1);

    const test = (await (await post("/api/push/test", {})).json()) as { delivered: number };
    expect(test.delivered).toBe(1);
    expect(JSON.parse(sender.sent[0]!.payload).tag).toBe("test");

    expect(await (await post("/api/push/unsubscribe", { endpoint: sub.endpoint })).json()).toEqual({ ok: true, removed: true });
    expect(await (await post("/api/push/unsubscribe", { endpoint: sub.endpoint })).json()).toEqual({ ok: true, removed: false });
    expect(await store.listPushSubscriptions()).toEqual([]);
  });

  test("đăng ký sai: 400, không lưu", async () => {
    const { post, store } = startHttp(true);
    const res = await post("/api/push/subscribe", { ...subscription(), endpoint: "https://127.0.0.1/x" });
    expect(res.status).toBe(400);
    expect(await store.listPushSubscriptions()).toEqual([]);
    expect((await post("/api/push/unsubscribe", { endpoint: 5 })).status).toBe(400);
  });
});
