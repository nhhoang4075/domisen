// Service worker của Domisen. Chỉ giữ khung trang (HTML, JS, CSS, biểu tượng) để app mở nhanh
// và còn hiện trang khi mất mạng. Không bao giờ lưu đệm API hay WebSocket: trạng thái thiết bị
// phải luôn là thật, lấy từ server.
// Cách làm: lấy từ mạng trước, lưu bản mới vào bộ đệm; mạng lỗi thì dùng bản trong bộ đệm.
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
