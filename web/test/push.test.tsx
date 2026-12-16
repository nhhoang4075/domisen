import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { PushPanel } from "../src/components/PushPanel.tsx";
import { NoServiceWorkerError, pushSupport, urlBase64ToUint8Array, workerRegistration } from "../src/push.ts";

describe("pushSupport", () => {
  const all = { secure: true, hasServiceWorker: true, hasPushManager: true, hasNotification: true };
  test("đủ điều kiện thì ok", () => expect(pushSupport(all)).toBe("ok"));
  test("thiếu một trong service worker, Push API, Notification thì không hỗ trợ", () => {
    expect(pushSupport({ ...all, hasServiceWorker: false })).toBe("unsupported");
    expect(pushSupport({ ...all, hasPushManager: false })).toBe("unsupported");
    expect(pushSupport({ ...all, hasNotification: false })).toBe("unsupported");
  });
  test("mở bằng http thường (không phải localhost) thì cần https", () => {
    expect(pushSupport({ ...all, secure: false })).toBe("insecure");
  });
  test("trình duyệt không hỗ trợ được báo trước, kể cả khi cũng không https", () => {
    expect(pushSupport({ ...all, secure: false, hasPushManager: false })).toBe("unsupported");
  });
});

describe("urlBase64ToUint8Array", () => {
  test("giải mã base64 an toàn cho URL (có - và _, không có dấu =)", () => {
    // 0xfb 0xff 0xbe -> "-_--" ở dạng URL-safe
    expect([...urlBase64ToUint8Array("-_--")]).toEqual([0xfb, 0xff, 0xbe]);
    expect([...urlBase64ToUint8Array("YQ")]).toEqual([0x61]);
    expect([...urlBase64ToUint8Array("YWI")]).toEqual([0x61, 0x62]);
    expect(urlBase64ToUint8Array("").length).toBe(0);
  });
  test("khóa VAPID công khai (65 byte) giải ra đủ 65 byte, bắt đầu bằng 0x04", () => {
    const key = "BGtkbcjrO12YMoDuq2sCQeHlu47uPx3SHTgFKZFYiBW8Qr0D9vgyZSZPdw6_4ZFEI9Snk1VEAj2qTYI1I1YxBXE";
    const bytes = urlBase64ToUint8Array(key);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });
});

describe("workerRegistration", () => {
  const g = globalThis as unknown as { navigator?: unknown };
  const saved = g.navigator;
  const withReady = (ready: Promise<unknown>) => Object.defineProperty(globalThis, "navigator", { value: { serviceWorker: { ready } }, configurable: true });
  test("service worker sẵn sàng thì trả về đăng ký", async () => {
    const registration = { id: 1 };
    withReady(Promise.resolve(registration));
    expect(await workerRegistration(50)).toBe(registration as never);
    Object.defineProperty(globalThis, "navigator", { value: saved, configurable: true });
  });
  test("không bao giờ sẵn sàng thì báo lỗi rõ thay vì chờ mãi", async () => {
    withReady(new Promise(() => {}));
    await expect(workerRegistration(20)).rejects.toBeInstanceOf(NoServiceWorkerError);
    Object.defineProperty(globalThis, "navigator", { value: saved, configurable: true });
  });
});

describe("PushPanel", () => {
  test("lần vẽ đầu hiện tiêu đề và đang kiểm tra, chưa có nút bật", () => {
    const html = renderToString(<PushPanel />);
    expect(html).toContain("Thông báo về điện thoại");
    expect(html).toContain("Đang kiểm tra");
    expect(html).not.toContain("Bật thông báo trên thiết bị này");
  });
});

/** Chạy sw.js với một `self` giả để thử phần nhận thông báo. */
async function loadServiceWorker() {
  const listeners: Record<string, (event: unknown) => void> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const focused: string[] = [];
  let windows: { focus(): Promise<unknown> }[] = [];
  const self = {
    location: { origin: "http://localhost" },
    addEventListener: (type: string, fn: (event: unknown) => void) => void (listeners[type] = fn),
    registration: { showNotification: async (title: string, options: Record<string, unknown>) => void shown.push({ title, options }) },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url: string) => void opened.push(url),
      claim: async () => {},
    },
    skipWaiting: () => {},
  };
  new Function("self", "caches", await Bun.file(`${import.meta.dir}/../public/sw.js`).text())(self, {});
  const waited: Promise<unknown>[] = [];
  const waitUntil = (p: Promise<unknown>) => void waited.push(p);
  return {
    push: async (data: unknown) => {
      listeners.push!({ data, waitUntil });
      await Promise.all(waited.splice(0));
    },
    click: async (open: boolean) => {
      windows = open ? [{ focus: async () => void focused.push("focus") }] : [];
      let closed = false;
      listeners.notificationclick!({ notification: { close: () => void (closed = true) }, waitUntil });
      await Promise.all(waited.splice(0));
      return closed;
    },
    shown,
    opened,
    focused,
  };
}

describe("service worker: thông báo đẩy", () => {
  test("nhận JSON {title, body, tag} thì hiện thông báo", async () => {
    const sw = await loadServiceWorker();
    await sw.push({ json: () => ({ title: "Domisen: báo động", body: "Phát hiện gas trong bếp", tag: "gas" }) });
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0]!.title).toBe("Domisen: báo động");
    expect(sw.shown[0]!.options).toMatchObject({ body: "Phát hiện gas trong bếp", tag: "gas", renotify: true, icon: "/icons/icon-192.png" });
  });

  test("nội dung không phải JSON thì dùng nguyên chữ làm nội dung; không có nội dung thì vẫn hiện thông báo", async () => {
    const sw = await loadServiceWorker();
    await sw.push({
      json: () => {
        throw new Error("không phải JSON");
      },
      text: () => "Có chuyện",
    });
    await sw.push(null);
    expect(sw.shown[0]!.title).toBe("Domisen");
    expect(sw.shown[0]!.options.body).toBe("Có chuyện");
    expect(sw.shown[1]!.options.body).toBe("");
  });

  test("bấm thông báo: đóng thông báo, đưa trang đang mở lên trước, nếu chưa mở thì mở trang chủ", async () => {
    const sw = await loadServiceWorker();
    expect(await sw.click(true)).toBe(true);
    expect(sw.focused).toEqual(["focus"]);
    expect(sw.opened).toEqual([]);
    await sw.click(false);
    expect(sw.opened).toEqual(["/"]);
  });
});
