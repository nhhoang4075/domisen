import { isDeepStrictEqual } from "node:util";
import type { BunRequest, Server, ServerWebSocket } from "bun";
import { DEVICES, ROOMS } from "./core/devices.ts";
import { Access, APP_PIN } from "./core/access.ts";
import { isHistoryField } from "./core/history.ts";
import { checkSubscription, testPayload } from "./core/push.ts";
import { consoleLogger, systemClock, type Broker, type Store } from "./core/ports.ts";
import { actorLabel, SESSION_NAME_MAX, type Actor, type Session, type SessionView } from "./core/sessions.ts";
import { Sessions } from "./services/sessions.ts";
import type { PushSubscription, ServerMessage } from "./core/types.ts";
import type { Domisen } from "./services/domisen.ts";
import type { FixedRules } from "./services/fixedRules.ts";
import type { HomeModes } from "./services/modes.ts";
import { isMode, MODES } from "./core/modes.ts";
import { ruleFields } from "./core/userRules.ts";
import type { PushNotifier } from "./services/pushNotifier.ts";
import type { UserRules } from "./services/userRules.ts";

const WS_TOPIC = "house";
const REVOKED_CODE = 4001;

interface SocketData {
  sessionId: string | null;
}

export type HttpServer = Server<SocketData>;

export type Audit = (req: Request, text: string, data?: Record<string, unknown>) => Promise<unknown>;

const actors = new WeakMap<Request, Actor>();
const actorOf = (req: Request): Actor => actors.get(req) ?? { name: "Web", ip: "unknown", sessionId: null };
const silent: Audit = async () => undefined;

export const auditor =
  (domisen: Domisen): Audit =>
  (req, text, data) => {
    const actor = actorOf(req);
    return domisen.record({ kind: "admin", severity: "info", message: `${actorLabel(actor)}: ${text}`, data: { ...data, actor } });
  };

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
  sessions?: Sessions;
  onNewDevice?: (session: Session) => void;
  onPinChanged?: (actor: Actor, recipients: PushSubscription[]) => Promise<unknown>;
}

export const PIN_SETTING = "access-pin";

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

export function handle<R extends Request>(fn: (req: R, server: HttpServer) => Promise<Response> | Response) {
  return async (req: R, server: HttpServer): Promise<Response> => {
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

export function fixedRuleRoutes(rules: FixedRules, audit: Audit = silent) {
  return {
    "/api/settings/rules": {
      GET: () => json(rules.getSettings()),
      PUT: handle(async (req) => {
        const patch = await readJson(req);
        const before = rules.getSettings();
        const result = await rules.updateSettings(patch);
        if (!result.ok) return errorResponse(400, result.error);
        if (!isDeepStrictEqual(before, result.settings)) await audit(req, "đổi cài đặt luật có sẵn");
        return json(result.settings);
      }),
    },
  };
}

export function userRuleRoutes(rules: UserRules, audit: Audit = silent) {
  const idOf = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : undefined);
  return {
    "/api/rules": {
      GET: () => json({ rules: rules.list() }),
      POST: handle(async (req) => {
        const result = await rules.add(await readJson(req));
        if (!result.ok) return errorResponse(400, result.error);
        await audit(req, `thêm luật "${result.rule.name}"`);
        return json(result.rule, 201);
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
        const body = await readJson(req);
        const before = rules.list().find((r) => r.id === id);
        const result = await rules.update(id, body);
        if (!result.ok) return errorResponse(result.notFound ? 404 : 400, result.error);
        const change = before && before.enabled !== result.rule.enabled ? (result.rule.enabled ? "bật" : "tắt") : "sửa";
        if (result.rule !== before) await audit(req, `${change} luật "${result.rule.name}"`);
        return json(result.rule);
      }),
      DELETE: handle(async (req: BunRequest<"/api/rules/:id">) => {
        const id = idOf(req.params.id);
        const name = rules.list().find((r) => r.id === id)?.name;
        const removed = id !== undefined && (await rules.remove(id));
        if (!removed) return errorResponse(404, "không có luật này");
        await audit(req, `xoá luật "${name}"`);
        return json({ ok: true });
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
        await push.store.savePushSubscription(checked.subscription, actorOf(req).sessionId);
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

export function modeRoutes(modes: HomeModes, store: Store, audit: Audit = silent) {
  return {
    "/api/mode": {
      GET: () => json({ mode: modes.current(), modes: MODES }),
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { mode?: unknown };
        if (!isMode(body?.mode)) {
          return errorResponse(400, `mode phải là một trong: ${MODES.map((m) => m.id).join(", ")}`);
        }
        await modes.setMode(body.mode, "web", actorOf(req));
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
        const known = await store.findCard(uid);
        if (known?.name === name) return json(known, 201);
        const card = await store.saveCard(uid, name);
        await audit(req, `thêm thẻ "${name}" (${uid})`);
        return json(card, 201);
      }),
    },

    "/api/cards/:uid": {
      DELETE: handle(async (req: BunRequest<"/api/cards/:uid">) => {
        const uid = req.params.uid.toUpperCase();
        const card = await store.findCard(uid);
        if (!(await store.removeCard(uid))) return errorResponse(404, "không có thẻ này");
        await audit(req, `xoá thẻ "${card?.name}" (${uid})`);
        return json({ ok: true });
      }),
    },

    "/api/demo/gas": {
      POST: handle(async (req) => {
        const body = (await readJson(req)) as { on?: unknown };
        if (typeof body?.on !== "boolean") return errorResponse(400, "on phải là true hoặc false");
        await audit(req, `${body.on ? "bật" : "tắt"} giả lập rò gas`);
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

function clientAddress(req: Request, server: HttpServer | undefined, trustProxy: boolean): string {
  const forwarded = trustProxy ? req.headers.get("x-real-ip") : null;
  return forwarded ?? server?.requestIP(req)?.address ?? "unknown";
}

function admit(req: Request, server: HttpServer | undefined, access: Access, sessions: Sessions, trustProxy: boolean): Actor | undefined {
  const ip = clientAddress(req, server, trustProxy);
  const via = new URL(req.url).searchParams.get("via") === "voice" ? ({ via: "voice" } as const) : {};
  if (!access.required) return { name: "Web", ip, sessionId: null, ...via };
  const id = access.sessionOf(tokenOf(req));
  const session = id ? sessions.get(id) : undefined;
  if (!session) return undefined;
  sessions.touch(session.id, ip);
  return { name: session.name, ip, sessionId: session.id, ...via };
}

export function protectRoutes(routes: Record<string, unknown>, access: Access, sessions: Sessions, trustProxy = false): Record<string, unknown> {
  const wrap = (handler: unknown): unknown =>
    typeof handler === "function"
      ? (req: Request, server: never) => {
          const actor = admit(req, server, access, sessions, trustProxy);
          if (!actor) return errorResponse(401, "cần nhập PIN");
          actors.set(req, actor);
          return (handler as RouteHandler)(req as never, server);
        }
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

export function accessRoutes(access: Access, sessions: Sessions, trustProxy = false, onNewDevice?: (session: Session) => void) {
  return {
    "/api/auth": { GET: () => json({ required: access.required }) },
    "/api/login": {
      POST: handle(async (req, server) => {
        const body = (await readJson(req)) as { pin?: unknown; device?: unknown };
        const who = clientAddress(req, server, trustProxy);
        const result = access.login(body?.pin, who);
        if (!result.ok) {
          const headers = result.reason === "locked" ? { "retry-after": String(result.retryAfterSeconds) } : undefined;
          return Response.json({ error: result.error }, { status: result.reason === "locked" ? 429 : 401, headers });
        }
        if (!access.required) return json({ token: "" });
        const signed = await sessions.signIn(body.device, req.headers.get("user-agent"), who);
        if (!signed) return errorResponse(409, "thiết bị này vừa bị đăng xuất, thử lại");
        if (signed.isNew) onNewDevice?.(signed.session);
        return json({ token: access.issue(signed.session.id) });
      }),
    },
  };
}

export function pinRoutes(access: Access, sessions: Sessions, store: Store, trustProxy: boolean, onChanged: (actor: Actor, recipients: PushSubscription[]) => Promise<unknown>) {
  return {
    "/api/pin": {
      POST: handle(async (req, server) => {
        if (!access.required) return errorResponse(409, "máy chủ chưa đặt ACCESS_PIN nên không có PIN để đổi");
        const body = (await readJson(req)) as { current?: unknown; next?: unknown };
        const checked = access.login(body?.current, clientAddress(req, server, trustProxy));
        if (!checked.ok) {
          return checked.reason === "locked" ? errorResponse(429, checked.error) : errorResponse(403, "PIN hiện tại không đúng");
        }
        if (typeof body.next !== "string" || !APP_PIN.test(body.next)) return errorResponse(400, "PIN mới phải gồm 4 đến 12 chữ số");
        if (access.matches(body.next)) return errorResponse(400, "PIN mới phải khác PIN hiện tại");
        const actor = actorOf(req);
        const record = access.record(body.next);
        await store.setSetting(PIN_SETTING, record);
        access.restore(record);
        const recipients = await store.listPushSubscriptions().catch(() => []);
        const removed = await sessions.revokeOthers(actor.sessionId);
        const cleared = await store.removeUnownedPushSubscriptions().then(
          () => true,
          (e) => (consoleLogger.error("Could not remove unowned push subscriptions", e), false),
        );
        await onChanged(actor, recipients);
        return json({ token: access.issue(actor.sessionId ?? ""), complete: removed && cleared });
      }),
    },
  };
}

export function sessionRoutes(sessions: Sessions, audit: Audit = silent) {
  const view = ({ keyHash: _, ...session }: Session, current: string | null): SessionView => ({ ...session, current: session.id === current, online: sessions.online(session.id) });
  return {
    "/api/sessions": {
      GET: handle((req) => json({ sessions: sessions.list().map((s) => view(s, actorOf(req).sessionId)) })),
    },
    "/api/sessions/:id": {
      PUT: handle(async (req: BunRequest<"/api/sessions/:id">) => {
        const body = (await readJson(req)) as { name?: unknown };
        const name = typeof body?.name === "string" ? body.name.trim() : "";
        if (name.length < 1 || name.length > SESSION_NAME_MAX) return errorResponse(400, `name phải từ 1 đến ${SESSION_NAME_MAX} ký tự`);
        const before = sessions.get(req.params.id)?.name;
        const session = await sessions.rename(req.params.id, name);
        if (!session) return errorResponse(404, "không có thiết bị này");
        if (before !== name) await audit(req, `đổi tên thiết bị "${before}" thành "${name}"`);
        return json(view(session, actorOf(req).sessionId));
      }),
      DELETE: handle(async (req: BunRequest<"/api/sessions/:id">) => {
        const session = await sessions.revoke(req.params.id);
        if (!session) return errorResponse(404, "không có thiết bị này");
        await audit(req, `đăng xuất thiết bị "${session.name}"`);
        return json({ ok: true });
      }),
    },
  };
}

export function createHttpServer(deps: HttpDeps): HttpServer {
  const { domisen, store, broker } = deps;
  const access = deps.access ?? new Access(undefined, systemClock);
  const sessions = deps.sessions ?? new Sessions({ store, clock: systemClock, log: consoleLogger });
  const trustProxy = deps.trustProxy ?? false;
  const sockets = new Set<ServerWebSocket<SocketData>>();

  const newDevice = (session: Session) => {
    void domisen.record({
      kind: "login",
      severity: "warning",
      message: `Thiết bị mới đăng nhập: ${session.name} (IP ${session.ip})`,
      data: { actor: { name: session.name, ip: session.ip, sessionId: session.id } },
    });
    deps.onNewDevice?.(session);
  };

  const pinChanged = async (actor: Actor, recipients: PushSubscription[]) => {
    await domisen.record({
      kind: "login",
      severity: "warning",
      message: `${actorLabel(actor)}: đổi PIN, đăng xuất các thiết bị khác`,
      data: { actor },
    });
    deps.onPinChanged?.(actor, recipients).catch(() => {});
  };

  const routes: Record<string, unknown> = {
    "/api/health": () => json({ ok: true, broker: broker.connected() }),

    "/api/devices": () => json({ rooms: ROOMS, devices: DEVICES }),

    "/api/state": () => json(domisen.snapshot()),

    "/api/devices/:room/:device/cmd": {
      POST: handle(async (req: BunRequest<"/api/devices/:room/:device/cmd">) => {
        const deviceId = `${req.params.room}/${req.params.device}`;
        const result = await domisen.sendCommand(deviceId, await readJson(req), "web", undefined, actorOf(req));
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

    ...accessRoutes(access, sessions, trustProxy, newDevice),
    ...sessionRoutes(sessions, auditor(domisen)),
    ...pinRoutes(access, sessions, store, trustProxy, pinChanged),
    ...(deps.routes as object),
  };

  const server = Bun.serve<SocketData>({
    port: deps.port,
    development: deps.development ?? false,
    ...(deps.tls ? { tls: deps.tls } : {}),
    routes: protectRoutes(routes, access, sessions, trustProxy) as never,
    fetch(req, server) {
      if (new URL(req.url).pathname === "/ws") {
        const actor = admit(req, server, access, sessions, trustProxy);
        if (!actor) return errorResponse(401, "cần nhập PIN");
        if (server.upgrade(req, { data: { sessionId: actor.sessionId } })) return undefined;
        return errorResponse(400, "cần kết nối WebSocket");
      }
      return errorResponse(404, "không tìm thấy");
    },

    websocket: {
      open(ws) {
        sockets.add(ws);
        if (ws.data.sessionId) sessions.connect(ws.data.sessionId);
        ws.subscribe(WS_TOPIC);
        const hello: ServerMessage = { type: "snapshot", ...domisen.snapshot() };
        ws.send(JSON.stringify(hello));
      },
      message() {
      },
      close(ws) {
        sockets.delete(ws);
        if (ws.data.sessionId) sessions.disconnect(ws.data.sessionId);
      },
    },
  });

  sessions.onRevoked((id) => {
    for (const ws of sockets) if (ws.data.sessionId === id) ws.close(REVOKED_CODE, "revoked");
  });

  domisen.subscribe((message) => {
    server.publish(WS_TOPIC, JSON.stringify(message));
  });

  return server;
}
