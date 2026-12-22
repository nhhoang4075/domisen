import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { PushPanel } from "../src/components/PushPanel.tsx";
import { NoServiceWorkerError, pushSupport, urlBase64ToUint8Array, workerRegistration } from "../src/push.ts";

describe("pushSupport", () => {
  const all = { secure: true, hasServiceWorker: true, hasPushManager: true, hasNotification: true };
  test("ok when everything is available", () => expect(pushSupport(all)).toBe("ok"));
  test("unsupported without service worker, Push API or Notification", () => {
    expect(pushSupport({ ...all, hasServiceWorker: false })).toBe("unsupported");
    expect(pushSupport({ ...all, hasPushManager: false })).toBe("unsupported");
    expect(pushSupport({ ...all, hasNotification: false })).toBe("unsupported");
  });
  test("plain http (not localhost) needs https", () => {
    expect(pushSupport({ ...all, secure: false })).toBe("insecure");
  });
  test("unsupported is reported first, even without https", () => {
    expect(pushSupport({ ...all, secure: false, hasPushManager: false })).toBe("unsupported");
  });
});

describe("urlBase64ToUint8Array", () => {
  test("decodes URL-safe base64 (with - and _, no =)", () => {
    expect([...urlBase64ToUint8Array("-_--")]).toEqual([0xfb, 0xff, 0xbe]);
    expect([...urlBase64ToUint8Array("YQ")]).toEqual([0x61]);
    expect([...urlBase64ToUint8Array("YWI")]).toEqual([0x61, 0x62]);
    expect(urlBase64ToUint8Array("").length).toBe(0);
  });
  test("a 65-byte VAPID public key decodes to 65 bytes starting with 0x04", () => {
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
  test("returns the registration when the worker is ready", async () => {
    const registration = { id: 1 };
    withReady(Promise.resolve(registration));
    expect(await workerRegistration(50)).toBe(registration as never);
    Object.defineProperty(globalThis, "navigator", { value: saved, configurable: true });
  });
  test("fails clearly instead of waiting forever", async () => {
    withReady(new Promise(() => {}));
    await expect(workerRegistration(20)).rejects.toBeInstanceOf(NoServiceWorkerError);
    Object.defineProperty(globalThis, "navigator", { value: saved, configurable: true });
  });
});

describe("PushPanel", () => {
  test("first render shows the title and checking state, no button yet", () => {
    const html = renderToString(<PushPanel />);
    expect(html).toContain("Thông báo");
    expect(html).toContain("Đang kiểm tra");
    expect(html).not.toContain("Bật thông báo trên thiết bị này");
  });
});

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

describe("service worker: push notifications", () => {
  test("shows a notification from JSON {title, body, tag}", async () => {
    const sw = await loadServiceWorker();
    await sw.push({ json: () => ({ title: "Domisen: báo động", body: "Phát hiện gas trong bếp", tag: "gas" }) });
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0]!.title).toBe("Domisen: báo động");
    expect(sw.shown[0]!.options).toMatchObject({ body: "Phát hiện gas trong bếp", tag: "gas", renotify: true, icon: "/icons/icon-192.png" });
  });

  test("non-JSON content becomes the body; empty content still notifies", async () => {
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

  test("click closes it and focuses the open page, or opens the home page", async () => {
    const sw = await loadServiceWorker();
    expect(await sw.click(true)).toBe(true);
    expect(sw.focused).toEqual(["focus"]);
    expect(sw.opened).toEqual([]);
    await sw.click(false);
    expect(sw.opened).toEqual(["/"]);
  });
});
