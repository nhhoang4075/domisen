import type { BunRequest, Server } from "bun";
import { DEVICES, ROOMS } from "./core/devices.ts";
import { Access } from "./core/access.ts";
import { isHistoryField } from "./core/history.ts";
import { checkSubscription, testPayload } from "./core/push.ts";
import { systemClock, type Broker, type Store } from "./core/ports.ts";
import type { ServerMessage } from "./core/types.ts";
import type { Domisen } from "./services/domisen.ts";
import type { FixedRules } from "./services/fixedRules.ts";
import type { HomeModes } from "./services/modes.ts";
import { isMode, MODES } from "./core/modes.ts";
import { ruleFields } from "./core/userRules.ts";
import type { PushNotifier } from "./services/pushNotifier.ts";
import type { UserRules } from "./services/userRules.ts";

const WS_TOPIC = "house";

export interface HttpDeps {
  domisen: Domisen;
  store: Store;
  broker: Broker;
  port: number;
  routes?: Record<string, unknown>;
  development?: boolean;
  tls?: { cert: string; key: string };
  access?: Access;
  trustProxy?: boolean;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const errorResponse = (status: number, error: string) => Response.json({ error }, { status });

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "thân yêu cầu phải là JSON");
  }
}

export function handle<R extends Request>(fn: (req: R, server: Server<undefined>) => Promise<Response> | Response) {
  return async (req: R, server: Server<undefined>): Promise<Response> => {
    try {
      return await fn(req, server);
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e.status, e.message);
      console.error(`Failed on ${req.method} ${new URL(req.url).pathname}`, e);
      return errorResponse(500, "lỗi máy chủ");
    }
  };
}

export function intParam(url: URL, name: string, fallback: number, min: number, max: number): number {
  const raw = url.searchParams.get(name);
  if (raw === null) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${name} phải là số nguyên từ ${min} đến ${max}`);
  }
  return value;
}

export function bucketSecondsFor(minutes: number): number {
  return Math.max(10, Math.ceil((minutes * 60) / 360));
}

export function fixedRuleRoutes(rules: FixedRules) {
  return {
    "/api/settings/rules": {
      GET: () => json(rules.getSettings()),
      PUT: handle(async (req) => {
        const result = await rules.updateSettings(await readJson(req));
        return result.ok ? json(result.settings) : errorResponse(400, result.error);
      }),
    },
  };
}

export function userRuleRoutes(rules: UserRules) {
  const idOf = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : undefined);
  return {
    "/api/rules": {
      GET: () => json({ rules: rules.list() }),
      POST: handle(async (req) => {
        const result = await rules.add(await readJson(req));
        return result.ok ? json(result.rule, 201) : errorResponse(400, result.error);
      }),
    },
    "/api/rules/fields": {
      GET: () =>
        json({
          devices: DEVICES.map((d) => ({ deviceId: d.id, label: d.label, fields: ruleFields(d.id) })).filter(
            (d) => Object.keys(d.fields).length > 0,
          ),
        }),
    },
    "/api/rules/:id": {
      PUT: handle(async (req: BunRequest<"/api/rules/:id">) => {
        const id = idOf(req.params.id);
        if (id === undefined) return errorResponse(404, "không có luật này");
        const result = await rules.update(id, await readJson(req));
        if (result.ok) return json(result.rule);
        return errorResponse(result.notFound ? 404 : 400, result.error);
      }),
      DELETE: handle(async (req: BunRequest<"/api/rules/:id">) => {
        const id = idOf(req.params.id);
        const removed = id !== undefined && (await rules.remove(id));
        return removed ? json({ ok: true }) : errorResponse(404, "không có luật này");
      }),
    },
  };
}

export function pushRoutes(push: { notifier: PushNotifier; store: Store; publicKey: string } | undefined) {
  if (!push) {
    return { "/api/push/key": { GET: () => errorResponse(404, "máy chủ chưa cấu hình thông báo đẩy (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT)") } };
  }
  return {
    "/api/push/key": { GET: () => json({ publicKey: push.publicKey }) },
    "/api/push/subscribe": {
      POST: handle(async (req) => {
        const checked = checkSubscription(await readJson(req));
        if (!checked.ok) return errorResponse(400, checked.error);
        await push.store.savePushSubscription(checked.subscription);
        return json({ ok: true }, 201);
      }),
    },
    "/api/push/unsubscribe": {
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { endpoint?: unknown };
        if (typeof body?.endpoint !== "string") return errorResponse(400, "endpoint phải là chuỗi");
        return json({ ok: true, removed: await push.store.removePushSubscription(body.endpoint) });
      }),
    },
    "/api/push/test": {
      POST: handle(async () => json({ ok: true, delivered: await push.notifier.broadcast(testPayload(new Date())) })),
    },
  };
}

const CARD_UID = /^[0-9A-F]{4,20}$/;

export function modeRoutes(modes: HomeModes, store: Store) {
  return {
    "/api/mode": {
      GET: () => json({ mode: modes.current(), modes: MODES }),
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { mode?: unknown };
        if (!isMode(body?.mode)) {
          return errorResponse(400, `mode phải là một trong: ${MODES.map((m) => m.id).join(", ")}`);
        }
        await modes.setMode(body.mode, "web");
        return json({ ok: true, mode: body.mode }, 202);
      }),
    },

    "/api/cards": {
      GET: handle(async () => {
        const cards = await store.listCards();
        const unknown = modes.unknownCard();
        const lastUnknown = unknown && !cards.some((c) => c.uid === unknown.uid) ? unknown : null;
        return json({ cards, lastUnknown });
      }),
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { uid?: unknown; name?: unknown };
        const uid = typeof body?.uid === "string" ? body.uid.trim().toUpperCase() : "";
        const name = typeof body?.name === "string" ? body.name.trim() : "";
        if (!CARD_UID.test(uid)) return errorResponse(400, "uid phải là chuỗi hex 4 đến 20 ký tự, ví dụ A3F2197C");
        if (name.length < 1 || name.length > 40) return errorResponse(400, "name phải từ 1 đến 40 ký tự");
        return json(await store.saveCard(uid, name), 201);
      }),
    },

    "/api/cards/:uid": {
      DELETE: handle(async (req: BunRequest<"/api/cards/:uid">) => {
        const removed = await store.removeCard(req.params.uid.toUpperCase());
        return removed ? json({ ok: true }) : errorResponse(404, "không có thẻ này");
      }),
    },

    "/api/demo/gas": {
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { on?: unknown };
        if (typeof body?.on !== "boolean") return errorResponse(400, "on phải là true hoặc false");
        await modes.simulateGas(body.on);
        return json({ ok: true, on: body.on }, 202);
      }),
    },
  };
}

const PUBLIC_API = new Set(["/api/health", "/api/auth", "/api/login"]);

export function tokenOf(req: Request): string | undefined {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return new URL(req.url).searchParams.get("token") ?? undefined;
}

type RouteHandler = (req: never, server: never) => Response | Promise<Response>;

export function protectRoutes(routes: Record<string, unknown>, access: Access): Record<string, unknown> {
  const wrap = (handler: unknown): unknown =>
    typeof handler === "function"
      ? (req: Request, server: never) =>
          access.check(tokenOf(req)) ? (handler as RouteHandler)(req as never, server) : errorResponse(401, "cần nhập PIN")
      : handler;
  const out: Record<string, unknown> = {};
  for (const [path, value] of Object.entries(routes)) {
    if (!path.startsWith("/api/") || PUBLIC_API.has(path)) {
      out[path] = value;
    } else if (typeof value === "function") {
      out[path] = wrap(value);
    } else if (value && typeof value === "object") {
      out[path] = Object.fromEntries(Object.entries(value).map(([method, fn]) => [method, wrap(fn)]));
    } else {
      out[path] = value;
    }
  }
  return out;
}

function clientAddress(req: Request, server: Server<undefined> | undefined, trustProxy: boolean): string {
  const forwarded = trustProxy ? req.headers.get("x-real-ip") : null;
  return forwarded ?? server?.requestIP(req)?.address ?? "unknown";
}

export function accessRoutes(access: Access, trustProxy = false) {
  return {
    "/api/auth": { GET: () => json({ required: access.required }) },
    "/api/login": {
      POST: handle(async (req, server) => {
        const body = (await readJson(req)) as { pin?: unknown };
        const who = clientAddress(req, server, trustProxy);
        const result = access.login(body?.pin, who);
        if (result.ok) return json({ token: result.token });
        const headers = result.reason === "locked" ? { "retry-after": String(result.retryAfterSeconds) } : undefined;
        return Response.json({ error: result.error }, { status: result.reason === "locked" ? 429 : 401, headers });
      }),
    },
  };
}

export function createHttpServer(deps: HttpDeps): Server<undefined> {
  const { domisen, store, broker } = deps;
  const access = deps.access ?? new Access(undefined, systemClock);

  const routes: Record<string, unknown> = {
    "/api/health": () => json({ ok: true, broker: broker.connected() }),

    "/api/devices": () => json({ rooms: ROOMS, devices: DEVICES }),

    "/api/state": () => json(domisen.snapshot()),

    "/api/devices/:room/:device/cmd": {
      POST: handle(async (req: BunRequest<"/api/devices/:room/:device/cmd">) => {
        const deviceId = `${req.params.room}/${req.params.device}`;
        const result = await domisen.sendCommand(deviceId, await readJson(req), "web");
        if (!result.ok) return errorResponse(result.reason === "offline" ? 503 : 400, result.error);
        return json({ ok: true, command: result.command }, 202);
      }),
    },

    "/api/events": handle(async (req) => {
      const url = new URL(req.url);
      const limit = intParam(url, "limit", 50, 1, 500);
      const before = url.searchParams.has("before") ? intParam(url, "before", 0, 1, Number.MAX_SAFE_INTEGER) : undefined;
      return json(await store.listEvents({ limit, beforeId: before }));
    }),

    "/api/climate/history": handle(async (req) => {
      const url = new URL(req.url);
      const minutes = intParam(url, "minutes", 60, 5, 7 * 24 * 60);
      const to = new Date();
      const from = new Date(to.getTime() - minutes * 60_000);
      return json(await store.climateHistory({ from, to, bucketSeconds: bucketSecondsFor(minutes) }));
    }),

    "/api/history": handle(async (req) => {
      const url = new URL(req.url);
      const deviceId = url.searchParams.get("device") ?? "";
      const field = url.searchParams.get("field") ?? "";
      if (!isHistoryField(deviceId, field)) return errorResponse(400, "không có số đo này để vẽ biểu đồ");
      const minutes = intParam(url, "minutes", 60, 5, 7 * 24 * 60);
      const to = new Date();
      const from = new Date(to.getTime() - minutes * 60_000);
      return json(await store.readingHistory({ deviceId, field, from, to, bucketSeconds: bucketSecondsFor(minutes) }));
    }),

    "/api/*": () => errorResponse(404, "không có đường dẫn này"),

    ...accessRoutes(access, deps.trustProxy),
    ...(deps.routes as object),
  };

  const server = Bun.serve({
    port: deps.port,
    development: deps.development ?? false,
    ...(deps.tls ? { tls: deps.tls } : {}),
    routes: protectRoutes(routes, access) as never,
    fetch(req, server) {
      if (new URL(req.url).pathname === "/ws") {
        if (!access.check(tokenOf(req))) return errorResponse(401, "cần nhập PIN");
        if (server.upgrade(req)) return undefined;
        return errorResponse(400, "cần kết nối WebSocket");
      }
      return errorResponse(404, "không tìm thấy");
    },

    websocket: {
      open(ws) {
        ws.subscribe(WS_TOPIC);
        const hello: ServerMessage = { type: "snapshot", ...domisen.snapshot() };
        ws.send(JSON.stringify(hello));
      },
      message() {
      },
    },
  });

  domisen.subscribe((message) => {
    server.publish(WS_TOPIC, JSON.stringify(message));
  });

  return server;
}
