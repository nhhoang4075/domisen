import type { Broker, Clock, Logger, PushSender, Store, Timers } from "../core/ports.ts";
import type { Card, ClimatePoint, HouseEvent, NewEvent, PushSubscription, ReadingPoint } from "../core/types.ts";
import type { RuleInput, UserRule } from "../core/userRules.ts";
import type { Session } from "../core/sessions.ts";

export interface Published {
  topic: string;
  payload: string;
  retain: boolean;
}

export class FakeBroker implements Broker {
  readonly published: Published[] = [];
  private handler: ((topic: string, payload: string, retained: boolean) => void) | undefined;
  private connectionHandler: ((connected: boolean) => void) | undefined;
  isConnected = true;

  connected(): boolean {
    return this.isConnected;
  }

  publish(topic: string, payload: string, options: { retain: boolean }): void {
    this.published.push({ topic, payload, retain: options.retain });
  }

  onMessage(handler: (topic: string, payload: string, retained: boolean) => void): void {
    this.handler = handler;
  }

  onConnectionChange(handler: (connected: boolean) => void): void {
    this.connectionHandler = handler;
  }

  setConnected(connected: boolean): void {
    this.isConnected = connected;
    this.connectionHandler?.(connected);
  }

  receive(topic: string, payload: string | object, retained = false): void {
    this.handler?.(topic, typeof payload === "string" ? payload : JSON.stringify(payload), retained);
  }

  sentTo(topic: string): unknown[] {
    return this.published.filter((p) => p.topic === topic).map((p) => JSON.parse(p.payload));
  }

  clear(): void {
    this.published.length = 0;
  }
}

export class FakeClock implements Clock, Timers {
  private timers: { at: number; seq: number; fn: () => void }[] = [];
  private seq = 0;

  constructor(private ms = Date.parse("2026-12-14T10:00:00Z")) {}

  now(): Date {
    return new Date(this.ms);
  }

  after(ms: number, fn: () => void): () => void {
    const timer = { at: this.ms + ms, seq: this.seq++, fn };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((t) => t !== timer);
    };
  }

  advance(ms: number): void {
    const end = this.ms + ms;
    for (;;) {
      const due = this.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
      if (!due) break;
      this.timers = this.timers.filter((t) => t !== due);
      this.ms = Math.max(this.ms, due.at);
      due.fn();
    }
    this.ms = end;
  }

  set(iso: string): void {
    this.ms = Date.parse(iso);
  }

  pending(): number {
    return this.timers.length;
  }
}

export class SilentLogger implements Logger {
  readonly lines: string[] = [];
  info(m: string): void {
    this.lines.push(m);
  }
  warn(m: string): void {
    this.lines.push(m);
  }
  error(m: string, e?: unknown): void {
    this.lines.push(`${m} ${e ?? ""}`);
  }
}

export interface Reading {
  deviceId: string;
  state: unknown;
  at: Date;
}

export class MemoryStore implements Store {
  readonly readings: Reading[] = [];
  readonly events: HouseEvent[] = [];
  readonly settings = new Map<string, unknown>();
  readonly cards = new Map<string, Card>();
  readonly pushSubscriptions = new Map<string, PushSubscription>();
  readonly rules = new Map<number, UserRule>();
  readonly sessions = new Map<string, Session>();
  readonly pushOwners = new Map<string, string>();
  private nextRuleId = 1;

  async saveReading(deviceId: string, state: unknown, at: Date): Promise<void> {
    this.readings.push({ deviceId, state, at });
  }

  async addEvent(event: NewEvent): Promise<HouseEvent> {
    const saved: HouseEvent = {
      id: this.events.length + 1,
      at: event.at.toISOString(),
      kind: event.kind,
      severity: event.severity,
      deviceId: event.deviceId ?? null,
      message: event.message,
      data: event.data ?? null,
    };
    this.events.push(saved);
    return saved;
  }

  async listEvents(options: { limit: number; beforeId?: number }): Promise<HouseEvent[]> {
    return this.events
      .filter((e) => options.beforeId === undefined || e.id < options.beforeId)
      .sort((a, b) => b.id - a.id)
      .slice(0, options.limit);
  }

  async climateHistory(options: { from: Date; to: Date; bucketSeconds: number }): Promise<ClimatePoint[]> {
    const bucketMs = options.bucketSeconds * 1000;
    const buckets = new Map<number, { temp: number[]; humidity: number[] }>();
    for (const r of this.readings) {
      if (r.deviceId !== "living/climate" || r.at < options.from || r.at > options.to) continue;
      const key = Math.floor(r.at.getTime() / bucketMs) * bucketMs;
      const b = buckets.get(key) ?? { temp: [], humidity: [] };
      const s = r.state as { temp?: unknown; humidity?: unknown };
      if (typeof s.temp === "number") b.temp.push(s.temp);
      if (typeof s.humidity === "number") b.humidity.push(s.humidity);
      buckets.set(key, b);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => a - b)
      .filter(([, b]) => b.temp.length > 0 || b.humidity.length > 0)
      .map(([key, b]) => ({ at: new Date(key).toISOString(), temp: avg(b.temp), humidity: avg(b.humidity) }));
  }

  async readingHistory(options: { deviceId: string; field: string; from: Date; to: Date; bucketSeconds: number }): Promise<ReadingPoint[]> {
    const bucketMs = options.bucketSeconds * 1000;
    const buckets = new Map<number, number[]>();
    for (const r of this.readings) {
      if (r.deviceId !== options.deviceId || r.at < options.from || r.at > options.to) continue;
      const value = (r.state as Record<string, unknown>)[options.field];
      if (typeof value !== "number") continue;
      const key = Math.floor(r.at.getTime() / bucketMs) * bucketMs;
      buckets.set(key, [...(buckets.get(key) ?? []), value]);
    }
    return [...buckets.entries()]
      .sort(([a], [b]) => a - b)
      .map(([key, values]) => ({ at: new Date(key).toISOString(), value: avg(values) }));
  }

  async getSetting<T>(key: string): Promise<T | undefined> {
    return this.settings.get(key) as T | undefined;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    this.settings.set(key, value);
  }

  async listCards(): Promise<Card[]> {
    return [...this.cards.values()];
  }

  async findCard(uid: string): Promise<Card | undefined> {
    return this.cards.get(uid);
  }

  async saveCard(uid: string, name: string): Promise<Card> {
    const card = { uid, name, createdAt: this.cards.get(uid)?.createdAt ?? new Date().toISOString() };
    this.cards.set(uid, card);
    return card;
  }

  async removeCard(uid: string): Promise<boolean> {
    return this.cards.delete(uid);
  }

  async listPushSubscriptions(): Promise<PushSubscription[]> {
    return [...this.pushSubscriptions.values()].map((s) => structuredClone(s));
  }

  async savePushSubscription(subscription: PushSubscription, sessionId?: string | null): Promise<void> {
    this.pushSubscriptions.set(subscription.endpoint, structuredClone(subscription));
    if (sessionId) this.pushOwners.set(subscription.endpoint, sessionId);
    else this.pushOwners.delete(subscription.endpoint);
  }

  async removePushSubscription(endpoint: string): Promise<boolean> {
    return this.pushSubscriptions.delete(endpoint);
  }

  async removeUnownedPushSubscriptions(): Promise<void> {
    for (const endpoint of this.pushSubscriptions.keys()) {
      if (!this.pushOwners.has(endpoint)) this.pushSubscriptions.delete(endpoint);
    }
  }

  async listSessions(): Promise<Session[]> {
    return [...this.sessions.values()].map((s) => ({ ...s }));
  }

  async saveSession(session: Session): Promise<void> {
    this.sessions.set(session.id, { ...session });
  }

  async updateSession(session: Session): Promise<void> {
    if (this.sessions.has(session.id)) this.sessions.set(session.id, { ...session });
  }

  async removeSession(id: string): Promise<boolean> {
    for (const [endpoint, owner] of this.pushOwners) {
      if (owner !== id) continue;
      this.pushSubscriptions.delete(endpoint);
      this.pushOwners.delete(endpoint);
    }
    return this.sessions.delete(id);
  }

  async listRules(): Promise<UserRule[]> {
    return [...this.rules.values()].map((r) => structuredClone(r));
  }

  async addRule(rule: RuleInput): Promise<UserRule> {
    const saved = { ...structuredClone(rule), id: this.nextRuleId++, createdAt: new Date().toISOString() };
    this.rules.set(saved.id, saved);
    return structuredClone(saved);
  }

  async updateRule(id: number, rule: RuleInput): Promise<UserRule | undefined> {
    const old = this.rules.get(id);
    if (!old) return undefined;
    const saved = { ...structuredClone(rule), id, createdAt: old.createdAt };
    this.rules.set(id, saved);
    return structuredClone(saved);
  }

  async removeRule(id: number): Promise<boolean> {
    return this.rules.delete(id);
  }
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export class FakePushSender implements PushSender {
  readonly sent: { endpoint: string; payload: string }[] = [];
  readonly gone = new Set<string>();
  readonly fail = new Set<string>();

  async send(subscription: PushSubscription, payload: string) {
    if (this.gone.has(subscription.endpoint)) return { ok: false as const, gone: true, error: "410" };
    if (this.fail.has(subscription.endpoint)) return { ok: false as const, gone: false, error: "lỗi mạng" };
    this.sent.push({ endpoint: subscription.endpoint, payload });
    return { ok: true as const };
  }
}
