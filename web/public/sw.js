// Service worker của Domisen. Chỉ giữ khung trang (HTML, JS, CSS, biểu tượng) để app mở nhanh
// và còn hiện trang khi mất mạng. Không bao giờ lưu đệm API hay WebSocket: trạng thái thiết bị
// phải luôn là thật, lấy từ server.
// Cách làm: lấy từ mạng trước, lưu bản mới vào bộ đệm; mạng lỗi thì dùng bản trong bộ đệm.
// Ngoài ra nhận thông báo đẩy (Web Push) từ server và hiện ra, kể cả khi không mở trang.
// Server phục vụ file này ở /sw.js (server/src/pwa.ts), không qua bộ gói của Bun.

const CACHE = "domisen-shell-v1";

function cacheable(request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/") || url.pathname === "/ws") return false;
  return true;
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!cacheable(request)) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((hit) => hit ?? (request.mode === "navigate" ? caches.match("/") : undefined)).then(
          (hit) => hit ?? new Response("Mất kết nối tới server Domisen", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }),
        ),
      ),
  );
});

// Thông báo đẩy: server gửi JSON { title, body, tag } (server/src/core/push.ts).
self.addEventListener("push", (event) => {
  let data = { title: "Domisen", body: "", tag: "domisen" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      // Cùng tag thì thay thông báo cũ, vẫn rung và kêu lại để không bỏ lỡ báo động mới.
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
    }),
  );
});

// Bấm thông báo thì mở (hoặc đưa lên trước) trang dashboard.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => "focus" in w);
      return open ? open.focus() : self.clients.openWindow("/");
    }),
  );
});
