// Bản giả của các port để test chạy không cần broker hay PostgreSQL.
// Giống adapters_fake của firmware: ghi lại những gì đã gửi, cho test giả lập tin đến và tua đồng hồ.

import type { Broker, Clock, Logger, Store, Timers } from "../core/ports.ts";
import type { Card, ClimatePoint, HouseEvent, NewEvent } from "../core/types.ts";

export interface Published {
  topic: string;
  payload: string;
  retain: boolean;
}

export class FakeBroker implements Broker {
  readonly published: Published[] = [];
  private handler: ((topic: string, payload: string, retained: boolean) => void) | undefined;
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

  /** Giả lập một tin đến từ broker. */
  receive(topic: string, payload: string | object, retained = false): void {
    this.handler?.(topic, typeof payload === "string" ? payload : JSON.stringify(payload), retained);
  }

  /** Các lệnh đã gửi tới một topic, đã giải JSON. */
  sentTo(topic: string): unknown[] {
    return this.published.filter((p) => p.topic === topic).map((p) => JSON.parse(p.payload));
  }

  clear(): void {
    this.published.length = 0;
  }
}

/** Đồng hồ và hẹn giờ giả: `advance` tua đồng hồ và chạy các việc đã đến giờ, theo đúng thứ tự. */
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
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}
