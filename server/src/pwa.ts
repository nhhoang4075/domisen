import { join } from "node:path";
import { PAGE_PATHS } from "../../web/src/pages.ts";

export const PUBLIC_DIR = join(import.meta.dir, "../../web/public");

export const ICON_FILES = [
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
] as const;

export function pageRoutes<T>(page: T): Record<string, T> {
  return Object.fromEntries(PAGE_PATHS.map((path) => [path, page]));
}

export function pwaRoutes(publicDir: string = PUBLIC_DIR): Record<string, Response> {
  const routes: Record<string, Response> = {
    "/sw.js": new Response(Bun.file(join(publicDir, "sw.js")), {
      headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
    }),
  };
  for (const name of ICON_FILES) {
    routes[`/icons/${name}`] = new Response(Bun.file(join(publicDir, "icons", name)));
  }
  return routes;
}
