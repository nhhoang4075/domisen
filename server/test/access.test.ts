import { afterEach, describe, expect, test } from "bun:test";
import type { Server } from "bun";
import { FakeClock } from "../src/adapters/memory.ts";
import { Access, LOCK_MS, MAX_FAILURES, MAX_TOTAL_FAILURES, TOKEN_TTL_MS, TOTAL_WINDOW_MS, pinProblem } from "../src/core/access.ts";
import { loadConfig } from "../src/config.ts";
import { createHttpServer } from "../src/http.ts";
import { setup } from "./helpers.ts";

describe("Access (core)", () => {
  test("no PIN means no lock and any token passes", () => {
    const access = new Access(undefined, new FakeClock());
    expect(access.required).toBe(false);
    expect(access.check(undefined)).toBe(true);
    expect(access.login("bất kỳ", "ip")).toEqual({ ok: true, token: "" });
  });

  test("the right PIN gives a token that passes; missing or wrong tokens do not", () => {
    const access = new Access("1234", new FakeClock());
    const result = access.login("1234", "ip");
    expect(result.ok).toBe(true);
    const token = result.ok ? result.token : "";
    expect(access.check(token)).toBe(true);
    expect(access.check(undefined)).toBe(false);
    expect(access.check("")).toBe(false);
    expect(access.check("abc")).toBe(false);
    expect(access.check(`${token}0`)).toBe(false);
    expect(access.check(token.replace(/^\d+/, (n) => String(Number(n) + 1)))).toBe(false);
  });

  test("wrong or non-string PIN: rejected, no token", () => {
    const access = new Access("1234", new FakeClock());
    expect(access.login("0000", "ip")).toMatchObject({ ok: false, reason: "wrong" });
    expect(access.login(1234, "ip")).toMatchObject({ ok: false, reason: "wrong" });
    expect(access.login(undefined, "ip")).toMatchObject({ ok: false, reason: "wrong" });
  });

  test("tokens expire after 30 days", () => {
    const clock = new FakeClock();
    const access = new Access("1234", clock);
    const token = (access.login("1234", "ip") as { token: string }).token;
    clock.advance(TOKEN_TTL_MS - 1000);
    expect(access.check(token)).toBe(true);
    clock.advance(2000);
    expect(access.check(token)).toBe(false);
  });

  test("a token of another PIN fails (changing the PIN signs everyone out)", () => {
    const clock = new FakeClock();
    const old = (new Access("1234", clock).login("1234", "ip") as { token: string }).token;
    expect(new Access("1234", clock).check(old)).toBe(true);
    expect(new Access("9999", clock).check(old)).toBe(false);
  });

  test(`locked after ${MAX_FAILURES} wrong tries even with the right PIN, open again after the lockout`, () => {
    const clock = new FakeClock();
    const access = new Access("1234", clock);
    for (let i = 1; i < MAX_FAILURES; i++) {
      expect(access.login("x", "ip")).toMatchObject({ ok: false, reason: "wrong" });
    }
    const locked = access.login("x", "ip");
    expect(locked).toMatchObject({ ok: false, reason: "locked", retryAfterSeconds: LOCK_MS / 1000 });
    expect(access.login("1234", "ip")).toMatchObject({ ok: false, reason: "locked" });
    expect(access.login("1234", "ip-khac").ok).toBe(true);
    clock.advance(LOCK_MS + 1);
    expect(access.login("1234", "ip").ok).toBe(true);
  });

  test("a correct entry resets the failure count", () => {
    const access = new Access("1234", new FakeClock());
    for (let i = 1; i < MAX_FAILURES; i++) access.login("x", "ip");
    expect(access.login("1234", "ip").ok).toBe(true);
    for (let i = 1; i < MAX_FAILURES; i++) {
      expect(access.login("x", "ip")).toMatchObject({ reason: "wrong" });
    }
  });

  test("pinProblem: 4 to 32 characters", () => {
    expect(pinProblem("123")).toBeTruthy();
    expect(pinProblem("1234")).toBeUndefined();
    expect(pinProblem("x".repeat(32))).toBeUndefined();
    expect(pinProblem("x".repeat(33))).toBeTruthy();
  });
});

describe("ACCESS_PIN setting", () => {
  const base = { MQTT_URL: "mqtt://x", MQTT_USERNAME: "u", MQTT_PASSWORD: "p", DATABASE_URL: "postgres://x" };
  test("unset or empty: no lock", () => {
    expect(loadConfig(base).accessPin).toBeUndefined();
    expect(loadConfig({ ...base, ACCESS_PIN: "" }).accessPin).toBeUndefined();
  });
  test("a valid value is read; a short one stops with a reason", () => {
    expect(loadConfig({ ...base, ACCESS_PIN: "4321" }).accessPin).toBe("4321");
    expect(() => loadConfig({ ...base, ACCESS_PIN: "12" })).toThrow("ACCESS_PIN");
  });
});

let server: Server<undefined> | undefined;
afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

function start(pin: string | undefined, trustProxy = false) {
  const ctx = setup();
  const access = new Access(pin, ctx.clock);
  server = createHttpServer({ domisen: ctx.domisen, store: ctx.store, broker: ctx.broker, port: 0, access, trustProxy });
  const url = (path: string) => new URL(path, server!.url).toString();
  return { ...ctx, url };
}

const login = (url: (p: string) => string, pin: unknown) =>
  fetch(url("/api/login"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin }) });

describe("HTTP with a PIN", () => {
  test("/api/health and /api/auth are public", async () => {
    const { url } = start("1234");
    expect((await fetch(url("/api/health"))).status).toBe(200);
    expect(await (await fetch(url("/api/auth"))).json()).toEqual({ required: true });
  });

  test("without a token state, commands and events give 401 and nothing reaches the broker", async () => {
    const { url, broker } = start("1234");
    for (const path of ["/api/state", "/api/devices", "/api/events", "/api/climate/history", "/api/history", "/api/nope"]) {
      const res = await fetch(url(path));
      expect(res.status).toBe(401);
      expect(((await res.json()) as { error: string }).error).toBe("cần nhập PIN");
    }
    const cmd = await fetch(url("/api/devices/entrance/door/cmd"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ position: "open" }),
    });
    expect(cmd.status).toBe(401);
    expect(broker.sentTo("domisen/entrance/door/cmd")).toEqual([]);
  });

  test("signing in with the PIN lets commands reach the broker", async () => {
    const { url, broker } = start("1234");
    const res = await login(url, "1234");
    expect(res.status).toBe(200);
    const { token } = (await res.json()) as { token: string };
    const headers = { authorization: `Bearer ${token}` };
    expect((await fetch(url("/api/state"), { headers })).status).toBe(200);
    const cmd = await fetch(url("/api/devices/entrance/door/cmd"), {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ position: "open" }),
    });
    expect(cmd.status).toBe(202);
    expect(broker.sentTo("domisen/entrance/door/cmd")).toEqual([{ position: "open" }]);
  });

  test("wrong PIN: 401; too many: 429 with Retry-After", async () => {
    const { url } = start("1234");
    expect((await login(url, "0000")).status).toBe(401);
    for (let i = 1; i < MAX_FAILURES - 1; i++) await login(url, "0000");
    const locked = await login(url, "0000");
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toBe(String(LOCK_MS / 1000));
  });

  test("WebSocket: refused without a token, gets a snapshot with one", async () => {
    const { url } = start("1234");
    const wsUrl = (t?: string) => url(`/ws${t ? `?token=${t}` : ""}`).replace("http", "ws");
    const denied = await new Promise<string>((resolve) => {
      const ws = new WebSocket(wsUrl());
      ws.onopen = () => resolve("open");
      ws.onerror = () => resolve("error");
    });
    expect(denied).toBe("error");

    const { token } = (await (await login(url, "1234")).json()) as { token: string };
    const first = await new Promise<{ type: string }>((resolve, reject) => {
      const ws = new WebSocket(wsUrl(token));
      ws.onmessage = (e) => {
        resolve(JSON.parse(String(e.data)));
        ws.close();
      };
      ws.onerror = () => reject(new Error("không nối được"));
    });
    expect(first.type).toBe("snapshot");
  });

  test("without a PIN everything stays open and /api/auth reports required false", async () => {
    const { url } = start(undefined);
    expect(await (await fetch(url("/api/auth"))).json()).toEqual({ required: false });
    expect((await fetch(url("/api/state"))).status).toBe(200);
  });
});

describe("PIN lockout behind a proxy", () => {
  const attempt = (url: (p: string) => string, ip: string, pin: string) =>
    fetch(url("/api/login"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: JSON.stringify({ pin }),
    });

  test("locks the visitor who guessed wrong, not everyone behind the proxy", async () => {
    const { url } = start("1234", true);
    for (let i = 0; i < 5; i++) await attempt(url, "203.0.113.1", "0000");
    expect((await attempt(url, "203.0.113.1", "1234")).status).toBe(429);
    expect((await attempt(url, "203.0.113.2", "1234")).status).toBe(200);
  });

  test("ignores the header without a proxy, so it cannot be spoofed", async () => {
    const { url } = start("1234");
    for (let i = 0; i < 5; i++) await attempt(url, `203.0.113.${i}`, "0000");
    expect((await attempt(url, "203.0.113.9", "1234")).status).toBe(429);
  });
});

test("guessing from many addresses locks every login for a while, but keeps existing tokens", () => {
  const clock = new FakeClock();
  const access = new Access("1234", clock);
  const token = (access.login("1234", "owner") as { token: string }).token;
  for (let i = 0; i < MAX_TOTAL_FAILURES; i++) access.login("0000", `ip-${i}`);
  expect(access.login("1234", "fresh")).toMatchObject({ ok: false, reason: "locked" });
  expect(access.check(token)).toBe(true);
  clock.advance(TOTAL_WINDOW_MS + 1);
  expect(access.login("1234", "fresh").ok).toBe(true);
});
