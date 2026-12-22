import { SQL } from "bun";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { Store } from "../core/ports.ts";
import type { Card, ClimatePoint, HouseEvent, NewEvent, PushSubscription, ReadingPoint, Severity } from "../core/types.ts";
import type { Action, Condition, RuleInput, UserRule } from "../core/userRules.ts";
import type { Session } from "../core/sessions.ts";

const MIGRATIONS_DIR = join(import.meta.dir, "..", "..", "migrations");

const migrationId = (fileName: string): string => fileName.split("_")[0]!;

export class PostgresStore implements Store {
  constructor(readonly sql: SQL) {}

  static async connect(url: string): Promise<PostgresStore> {
    const sql = new SQL(url);
    await sql`SELECT 1`;
    return new PostgresStore(sql);
  }

  async migrate(): Promise<string[]> {
    await this.sql`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`;
    const rows = await this.sql`SELECT name FROM schema_migrations`;
    const done = new Set(rows.map((r: { name: string }) => migrationId(r.name)));
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
    const applied: string[] = [];
    for (const name of files) {
      if (done.has(migrationId(name))) continue;
      const text = await Bun.file(join(MIGRATIONS_DIR, name)).text();
      await this.sql.begin(async (tx) => {
        await tx.unsafe(text);
        await tx`INSERT INTO schema_migrations (name) VALUES (${name})`;
      });
      applied.push(name);
    }
    return applied;
  }

  async saveReading(deviceId: string, state: unknown, at: Date): Promise<void> {
    await this.sql`INSERT INTO readings (device_id, state, at) VALUES (${deviceId}, ${state as object}, ${at})`;
  }

  async addEvent(event: NewEvent): Promise<HouseEvent> {
    const data = event.data === undefined ? null : toJson(event.data);
    const [row] = await this.sql`
      INSERT INTO events (at, kind, severity, device_id, message, data)
      VALUES (${event.at}, ${event.kind}, ${event.severity}, ${event.deviceId ?? null}, ${event.message}, ${data}::text::jsonb)
      RETURNING *`;
    return toEvent(row);
  }

  async listEvents(options: { limit: number; beforeId?: number }): Promise<HouseEvent[]> {
    const rows =
      options.beforeId === undefined
        ? await this.sql`SELECT * FROM events ORDER BY id DESC LIMIT ${options.limit}`
        : await this.sql`SELECT * FROM events WHERE id < ${options.beforeId} ORDER BY id DESC LIMIT ${options.limit}`;
    return rows.map(toEvent);
  }

  async climateHistory(options: { from: Date; to: Date; bucketSeconds: number }): Promise<ClimatePoint[]> {
    const rows = await this.sql`
      SELECT date_bin(make_interval(secs => ${options.bucketSeconds}), at, timestamptz '2000-01-01 00:00:00+00') AS bucket,
             round(avg((state->>'temp')::numeric), 1)::float8     AS temp,
             round(avg((state->>'humidity')::numeric), 1)::float8 AS humidity
      FROM readings
      WHERE device_id = 'living/climate' AND at >= ${options.from} AND at <= ${options.to}
      GROUP BY bucket
      HAVING count(state->>'temp') > 0 OR count(state->>'humidity') > 0
      ORDER BY bucket`;
    return rows.map((r: { bucket: Date; temp: number | null; humidity: number | null }) => ({
      at: r.bucket.toISOString(),
      temp: r.temp,
      humidity: r.humidity,
    }));
  }

  async readingHistory(options: { deviceId: string; field: string; from: Date; to: Date; bucketSeconds: number }): Promise<ReadingPoint[]> {
    const rows = await this.sql`
      SELECT date_bin(make_interval(secs => ${options.bucketSeconds}), at, timestamptz '2000-01-01 00:00:00+00') AS bucket,
             round(avg((state->>${options.field})::numeric), 1)::float8 AS value
      FROM readings
      WHERE device_id = ${options.deviceId} AND at >= ${options.from} AND at <= ${options.to}
      GROUP BY bucket
      HAVING count(state->>${options.field}) > 0
      ORDER BY bucket`;
    return rows.map((r: { bucket: Date; value: number | null }) => ({ at: r.bucket.toISOString(), value: r.value }));
  }

  async getSetting<T>(key: string): Promise<T | undefined> {
    const [row] = await this.sql`SELECT value FROM settings WHERE key = ${key}`;
    return row ? (row.value as T) : undefined;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.sql`
      INSERT INTO settings (key, value) VALUES (${key}, ${toJson(value)}::text::jsonb)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  }

  async listCards(): Promise<Card[]> {
    return (await this.sql`SELECT * FROM cards ORDER BY created_at, uid`).map(toCard);
  }

  async findCard(uid: string): Promise<Card | undefined> {
    const [row] = await this.sql`SELECT * FROM cards WHERE uid = ${uid}`;
    return row ? toCard(row) : undefined;
  }

  async saveCard(uid: string, name: string): Promise<Card> {
    const [row] = await this.sql`
      INSERT INTO cards (uid, name) VALUES (${uid}, ${name})
      ON CONFLICT (uid) DO UPDATE SET name = EXCLUDED.name
      RETURNING *`;
    return toCard(row);
  }

  async listPushSubscriptions(): Promise<PushSubscription[]> {
    return (await this.sql`SELECT * FROM push_subscriptions ORDER BY created_at, endpoint`).map(
      (r: { endpoint: string; p256dh: string; auth: string }) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }),
    );
  }

  async savePushSubscription(subscription: PushSubscription, sessionId?: string | null): Promise<void> {
    await this.sql`
      INSERT INTO push_subscriptions (endpoint, p256dh, auth, session_id)
      VALUES (${subscription.endpoint}, ${subscription.keys.p256dh}, ${subscription.keys.auth}, ${sessionId ?? null})
      ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, session_id = EXCLUDED.session_id`;
  }

  async removePushSubscription(endpoint: string): Promise<boolean> {
    const rows = await this.sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} RETURNING endpoint`;
    return rows.length > 0;
  }

  async removeUnownedPushSubscriptions(): Promise<void> {
    await this.sql`DELETE FROM push_subscriptions WHERE session_id IS NULL`;
  }

  async listSessions(): Promise<Session[]> {
    return (await this.sql`SELECT * FROM sessions ORDER BY created_at, id`).map(toSession);
  }

  async saveSession(session: Session): Promise<void> {
    await this.sql`
      INSERT INTO sessions (id, name, ip, key_hash, created_at, last_seen_at)
      VALUES (${session.id}, ${session.name}, ${session.ip}, ${session.keyHash}, ${new Date(session.createdAt)}, ${new Date(session.lastSeenAt)})
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, ip = EXCLUDED.ip, last_seen_at = EXCLUDED.last_seen_at`;
  }

  async updateSession(session: Session): Promise<void> {
    await this.sql`
      UPDATE sessions SET name = ${session.name}, ip = ${session.ip}, last_seen_at = ${new Date(session.lastSeenAt)}
      WHERE id = ${session.id}`;
  }

  async removeSession(id: string): Promise<boolean> {
    const rows = await this.sql`DELETE FROM sessions WHERE id = ${id} RETURNING id`;
    return rows.length > 0;
  }

  async listRules(): Promise<UserRule[]> {
    return (await this.sql`SELECT * FROM rules ORDER BY id`).map(toRule);
  }

  async addRule(rule: RuleInput): Promise<UserRule> {
    const [row] = await this.sql`
      INSERT INTO rules (name, enabled, conditions, actions)
      VALUES (${rule.name}, ${rule.enabled}, ${toJson(rule.conditions)}::text::jsonb, ${toJson(rule.actions)}::text::jsonb)
      RETURNING *`;
    return toRule(row);
  }

  async updateRule(id: number, rule: RuleInput): Promise<UserRule | undefined> {
    const [row] = await this.sql`
      UPDATE rules SET name = ${rule.name}, enabled = ${rule.enabled},
        conditions = ${toJson(rule.conditions)}::text::jsonb, actions = ${toJson(rule.actions)}::text::jsonb, updated_at = now()
      WHERE id = ${id} RETURNING *`;
    return row ? toRule(row) : undefined;
  }

  async removeRule(id: number): Promise<boolean> {
    const rows = await this.sql`DELETE FROM rules WHERE id = ${id} RETURNING id`;
    return rows.length > 0;
  }

  async removeCard(uid: string): Promise<boolean> {
    const rows = await this.sql`DELETE FROM cards WHERE uid = ${uid} RETURNING uid`;
    return rows.length > 0;
  }

  async close(): Promise<void> {
    await this.sql.close({ timeout: 5 });
  }
}

const toJson = (value: unknown) => JSON.stringify(value);

function toCard(row: { uid: string; name: string; created_at: Date }): Card {
  return { uid: row.uid, name: row.name, createdAt: row.created_at.toISOString() };
}

interface EventRow {
  id: string | number;
  at: Date;
  kind: string;
  severity: Severity;
  device_id: string | null;
  message: string;
  data: unknown;
}

function toEvent(row: EventRow): HouseEvent {
  return {
    id: Number(row.id),
    at: row.at.toISOString(),
    kind: row.kind,
    severity: row.severity,
    deviceId: row.device_id,
    message: row.message,
    data: row.data ?? null,
  };
}

function toSession(row: { id: string; name: string; ip: string; key_hash: string; created_at: Date; last_seen_at: Date }): Session {
  return {
    id: row.id,
    name: row.name,
    ip: row.ip,
    keyHash: row.key_hash,
    createdAt: row.created_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
  };
}

function toRule(row: {
  id: number;
  name: string;
  enabled: boolean;
  conditions: Condition[];
  actions: Action[];
  created_at: Date;
}): UserRule {
  return {
    id: Number(row.id),
    name: row.name,
    enabled: row.enabled,
    conditions: row.conditions,
    actions: row.actions,
    createdAt: row.created_at.toISOString(),
  };
}
