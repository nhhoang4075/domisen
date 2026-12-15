// App trên điện thoại (PWA): khi nào đăng ký service worker, service worker lưu đệm gì,
// và index.html có đủ thẻ để cài lên màn hình chính.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { canRegisterServiceWorker } from "../src/pwa.ts";

describe("canRegisterServiceWorker", () => {
  test("chỉ đăng ký khi trang mở bằng https hoặc localhost", () => {
    expect(canRegisterServiceWorker({ secure: true, hasServiceWorker: true })).toBe(true);
    // http://<IP laptop>:3000 trên điện thoại: không phải secure context.
    expect(canRegisterServiceWorker({ secure: false, hasServiceWorker: true })).toBe(false);
    expect(canRegisterServiceWorker({ secure: true, hasServiceWorker: false })).toBe(false);
  });
});

// Chạy sw.js trong một "self" giả để xem nó làm gì với từng yêu cầu.
type Listener = (event: unknown) => void;
async function loadServiceWorker(network: (req: Request) => Promise<Response>) {
  const listeners: Record<string, Listener> = {};
  const store = new Map<string, Response>();
  const cache = {
    put: async (req: Request, res: Response) => void store.set(req.url, res),
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["domisen-shell-v0", "domisen-shell-v1"],
    delete: async (key: string) => (deleted.push(key), true),
    match: async (req: Request | string) => store.get(typeof req === "string" ? new URL(req, ORIGIN).toString() : req.url)?.clone(),
  };
  const deleted: string[] = [];
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, fn: Listener) => void (listeners[type] = fn),
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
  };
  const code = await Bun.file(join(import.meta.dir, "../public/sw.js")).text();
  new Function("self", "caches", "fetch", code)(self, caches, network);

  async function request(path: string, init?: RequestInit & { mode?: string }) {
    const req = new Request(new URL(path, ORIGIN), init);
    if (init?.mode) Object.defineProperty(req, "mode", { value: init.mode });
    let responded: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    listeners.fetch!({ request: req, respondWith: (p: Promise<Response>) => (responded = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
    const res = responded ? await responded : undefined;
    await Promise.all(waits);
    return res;
  }
  return { listeners, store, deleted, request };
}
const ORIGIN = "https://192.168.1.10:3000";

describe("sw.js", () => {
  test("không đụng tới API, WebSocket, lệnh POST hay trang khác", async () => {
    const sw = await loadServiceWorker(async () => new Response("mạng"));
    expect(await sw.request("/api/state")).toBeUndefined();
    expect(await sw.request("/ws")).toBeUndefined();
    expect(await sw.request("/api/devices/living/fan/cmd", { method: "POST", body: "{}" })).toBeUndefined();
    expect(await sw.request("https://example.com/x.js")).toBeUndefined();
    expect(sw.store.size).toBe(0);
  });

  test("có mạng: lấy từ mạng và lưu bản mới", async () => {
    const sw = await loadServiceWorker(async () => new Response("trang mới"));
    const res = await sw.request("/");
    expect(await res!.text()).toBe("trang mới");
    expect(sw.store.has(`${ORIGIN}/`)).toBe(true);
  });

  test("mất mạng: dùng bản đã lưu, trang khác thì dùng trang chính", async () => {
    let online = true;
    const sw = await loadServiceWorker(async () => {
      if (!online) throw new TypeError("mất mạng");
      return new Response("khung trang");
    });
    await sw.request("/");
    online = false;
    expect(await (await sw.request("/"))!.text()).toBe("khung trang");
    expect(await (await sw.request("/khac", { mode: "navigate" }))!.text()).toBe("khung trang");
    const missing = await sw.request("/chunk-chua-luu.js");
    expect(missing!.status).toBe(503);
  });

  test("bản mới xóa bộ đệm cũ", async () => {
    const sw = await loadServiceWorker(async () => new Response(""));
    const waits: Promise<unknown>[] = [];
    sw.listeners.activate!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(sw.deleted).toEqual(["domisen-shell-v0"]);
  });
});

describe("index.html", () => {
  test("có manifest, biểu tượng iPhone, màu thanh trạng thái và viewport cho tai thỏ", async () => {
    const html = await Bun.file(join(import.meta.dir, "../index.html")).text();
    expect(html).toContain('rel="manifest" href="./public/manifest.webmanifest"');
    expect(html).toContain('rel="apple-touch-icon" href="./public/icons/apple-touch-icon.png"');
    expect(html).toContain('name="theme-color"');
    expect(html).toContain("viewport-fit=cover");
  });
});
