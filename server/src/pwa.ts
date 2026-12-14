// File của app trên điện thoại (PWA) cần đường dẫn cố định nên không đi qua bộ gói của Bun:
// service worker phải ở /sw.js để quản lý cả trang, biểu tượng ở /icons/... vì manifest trỏ tới đó.
// Manifest và biểu tượng trong <head> của web/index.html thì Bun tự gói như mọi file khác.
// Tài liệu route trả file: https://bun.com/docs/runtime/http/routing

import { join } from "node:path";

export const PUBLIC_DIR = join(import.meta.dir, "../../web/public");

export const ICON_FILES = [
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
] as const;

export function pwaRoutes(publicDir: string = PUBLIC_DIR): Record<string, Response> {
  const routes: Record<string, Response> = {
    // no-cache: trình duyệt luôn hỏi lại server, sửa sw.js là điện thoại nhận bản mới ngay lần mở sau.
    "/sw.js": new Response(Bun.file(join(publicDir, "sw.js")), {
      headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
    }),
  };
  for (const name of ICON_FILES) {
    routes[`/icons/${name}`] = new Response(Bun.file(join(publicDir, "icons", name)));
  }
  return routes;
}
