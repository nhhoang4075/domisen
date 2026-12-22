import type { Session } from "./sessions.ts";
import type { Card, ClimatePoint, HouseEvent, NewEvent, PushSubscription, ReadingPoint } from "./types.ts";
import type { RuleInput, UserRule } from "./userRules.ts";

export interface Broker {
  connected(): boolean;
  publish(topic: string, payload: string, options: { retain: boolean }): void;
  onMessage(handler: (topic: string, payload: string, retained: boolean) => void): void;
  onConnectionChange(handler: (connected: boolean) => void): void;
}

export interface Store {
  saveReading(deviceId: string, state: unknown, at: Date): Promise<void>;
  addEvent(event: NewEvent): Promise<HouseEvent>;
  listEvents(options: { limit: number; beforeId?: number }): Promise<HouseEvent[]>;
  climateHistory(options: { from: Date; to: Date; bucketSeconds: number }): Promise<ClimatePoint[]>;
  readingHistory(options: { deviceId: string; field: string; from: Date; to: Date; bucketSeconds: number }): Promise<ReadingPoint[]>;
  getSetting<T>(key: string): Promise<T | undefined>;
  setSetting(key: string, value: unknown): Promise<void>;

  listCards(): Promise<Card[]>;
  findCard(uid: string): Promise<Card | undefined>;
  saveCard(uid: string, name: string): Promise<Card>;
  removeCard(uid: string): Promise<boolean>;

  listPushSubscriptions(): Promise<PushSubscription[]>;
  savePushSubscription(subscription: PushSubscription, sessionId?: string | null): Promise<void>;
  removePushSubscription(endpoint: string): Promise<boolean>;
  removeUnownedPushSubscriptions(): Promise<void>;

  listSessions(): Promise<Session[]>;
  saveSession(session: Session): Promise<void>;
  updateSession(session: Session): Promise<void>;
  removeSession(id: string): Promise<boolean>;

  listRules(): Promise<UserRule[]>;
  addRule(rule: RuleInput): Promise<UserRule>;
  updateRule(id: number, rule: RuleInput): Promise<UserRule | undefined>;
  removeRule(id: number): Promise<boolean>;
}

export interface PushSender {
  send(subscription: PushSubscription, payload: string): Promise<{ ok: true } | { ok: false; gone: boolean; error: string }>;
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export interface Timers {
  after(ms: number, fn: () => void): () => void;
}

export const systemTimers: Timers = {
  after(ms, fn) {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
};

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}

export const consoleLogger: Logger = {
  info: (m) => console.log(m),
  warn: (m) => console.warn(m),
  error: (m, e) => console.error(m, e ?? ""),
};
