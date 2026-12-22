import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "bun";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHttpServer } from "../src/http.ts";
import { ICON_FILES, pageRoutes, PUBLIC_DIR, pwaRoutes } from "../src/pwa.ts";
import { setup } from "./helpers.ts";

let server: Server<undefined> | undefined;
afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

function start(tls?: { cert: string; key: string }) {
  const ctx = setup();
  server = createHttpServer({ domisen: ctx.domisen, store: ctx.store, broker: ctx.broker, port: 0, tls, routes: pwaRoutes() });
  return server;
}

interface Manifest {
  name?: string;
  short_name?: string;
  start_url?: string;
  display?: string;
  prefer_related_applications?: boolean;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
}

describe("page paths", () => {
  test("every tab path serves the same page", () => {
    expect(Object.keys(pageRoutes("page"))).toEqual(["/", "/charts", "/automation", "/log", "/settings"]);
    expect(new Set(Object.values(pageRoutes("page")))).toEqual(new Set(["page"]));
  });
});

describe("PWA files", () => {
  test("/sw.js is JavaScript and not cached for long", async () => {
    const s = start();
    const res = await fetch(new URL("/sw.js", s.url));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(await res.text()).toContain('addEventListener("fetch"');
  });

  test("every icon has a file and loads", async () => {
    const s = start();
    for (const name of ICON_FILES) {
      expect(await Bun.file(join(PUBLIC_DIR, "icons", name)).exists()).toBe(true);
      const res = await fetch(new URL(`/icons/${name}`, s.url));
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(name.endsWith(".svg") ? /image\/svg\+xml/ : /image\/png/);
    }
  });

  test("the manifest has what Chrome needs to install (MDN, Making PWAs installable)", async () => {
    const manifest = (await Bun.file(join(PUBLIC_DIR, "manifest.webmanifest")).json()) as Manifest;
    expect(manifest.name ?? manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe("/");
    expect(["standalone", "fullscreen", "minimal-ui"]).toContain(manifest.display ?? "");
    expect(manifest.prefer_related_applications ?? false).toBe(false);
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    const routes = Object.keys(pwaRoutes());
    for (const icon of manifest.icons) expect(routes).toContain(icon.src);
  });

  test("PNG sizes match the manifest", async () => {
    const manifest = (await Bun.file(join(PUBLIC_DIR, "manifest.webmanifest")).json()) as Manifest;
    for (const icon of manifest.icons) {
      const bytes = await Bun.file(join(PUBLIC_DIR, icon.src)).bytes();
      const view = new DataView(bytes.buffer, bytes.byteOffset);
      expect(`${view.getUint32(16)}x${view.getUint32(20)}`).toBe(icon.sizes);
    }
  });
});

describe.skipIf(!Bun.which("openssl"))("HTTPS", () => {
  let cert = "";
  let key = "";
  beforeAll(() => {
    const dir = mkdtempSync(join(tmpdir(), "domisen-tls-"));
    const out = Bun.spawnSync([
      "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost",
      "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
      "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem"),
    ]);
    if (out.exitCode !== 0) throw new Error(`openssl lỗi: ${out.stderr.toString()}`);
    cert = readFileSync(join(dir, "cert.pem"), "utf8");
    key = readFileSync(join(dir, "key.pem"), "utf8");
  });

  test("with a certificate it serves https and WebSocket over wss", async () => {
    const s = start({ cert, key });
    expect(s.url.protocol).toBe("https:");
    const url = new URL("/api/health", `https://localhost:${s.port}`);
    const res = await fetch(url, { tls: { ca: cert } });
    expect(await res.json()).toEqual({ ok: true, broker: true });

    const ws = new WebSocket(`wss://localhost:${s.port}/ws`, { tls: { ca: cert } });
    const first = await new Promise<{ type: string }>((resolve, reject) => {
      ws.onmessage = (e) => resolve(JSON.parse(String(e.data)));
      ws.onerror = () => reject(new Error("wss lỗi"));
    });
    ws.close();
    expect(first.type).toBe("snapshot");
  });
});
