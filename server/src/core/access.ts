import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Clock } from "./ports.ts";

export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_FAILURES = 5;
export const LOCK_MS = 60_000;
export const MAX_TOTAL_FAILURES = 30;
export const TOTAL_WINDOW_MS = 10 * 60_000;

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 32;
export const APP_PIN = /^\d{4,12}$/;

export interface PinRecord {
  salt: string;
  hash: string;
  envDigest: string;
}

const sameText = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export type LoginResult =
  | { ok: true }
  | { ok: false; reason: "wrong"; error: string }
  | { ok: false; reason: "locked"; error: string; retryAfterSeconds: number };

const digest = (value: string): string => createHmac("sha256", "domisen-access").update(value).digest("hex");
const hashPin = (pin: string, salt: string): string => scryptSync(pin, salt, 32).toString("hex");

export class Access {
  private stored: PinRecord | undefined;
  private key: string;
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>();

  private recent: number[] = [];

  constructor(
    private readonly pin: string | undefined,
    private readonly clock: Clock,
  ) {
    this.key = digest(pin ?? "");
  }

  get required(): boolean {
    return this.pin !== undefined;
  }

  restore(record: PinRecord): boolean {
    if (this.pin === undefined || record.envDigest !== hashPin(this.pin, record.salt)) return false;
    this.stored = record;
    this.key = digest(`${this.pin}.${record.salt}.${record.hash}`);
    return true;
  }

  record(next: string): PinRecord {
    const salt = randomBytes(16).toString("hex");
    return { salt, hash: hashPin(next, salt), envDigest: hashPin(this.pin ?? "", salt) };
  }

  matches(pin: unknown): boolean {
    if (this.pin === undefined || typeof pin !== "string") return false;
    return this.stored ? sameText(hashPin(pin, this.stored.salt), this.stored.hash) : sameText(pin, this.pin);
  }

  login(pin: unknown, who: string): LoginResult {
    if (this.pin === undefined) return { ok: true };
    const now = this.clock.now().getTime();
    const state = this.failures.get(who);
    if (state && state.lockedUntil > now) return this.locked(state.lockedUntil, now);
    this.recent = this.recent.filter((at) => at > now - TOTAL_WINDOW_MS);
    if (this.recent.length >= MAX_TOTAL_FAILURES) return this.locked(this.recent[0]! + TOTAL_WINDOW_MS, now);

    if (this.matches(pin)) {
      this.failures.delete(who);
      return { ok: true };
    }

    this.recent.push(now);
    const count = (state?.count ?? 0) + 1;
    if (count >= MAX_FAILURES) {
      const lockedUntil = now + LOCK_MS;
      this.failures.set(who, { count: 0, lockedUntil });
      return this.locked(lockedUntil, now);
    }
    this.failures.set(who, { count, lockedUntil: 0 });
    return { ok: false, reason: "wrong", error: "PIN không đúng" };
  }

  issue(sessionId: string): string {
    if (this.pin === undefined) return "";
    return this.sign(this.clock.now().getTime() + TOKEN_TTL_MS, sessionId);
  }

  sessionOf(token: string | undefined | null): string | undefined {
    if (this.pin === undefined || !token) return undefined;
    const [expires, sessionId] = token.split(".");
    const until = Number(expires);
    if (!sessionId || !Number.isFinite(until) || until <= this.clock.now().getTime()) return undefined;
    return sameText(token, this.sign(until, sessionId)) ? sessionId : undefined;
  }

  private sign(expires: number, sessionId: string): string {
    const payload = `${expires}.${sessionId}`;
    return `${payload}.${createHmac("sha256", this.key).update(payload).digest("hex")}`;
  }

  private locked(until: number, now: number): LoginResult {
    const retryAfterSeconds = Math.max(1, Math.ceil((until - now) / 1000));
    return {
      ok: false,
      reason: "locked",
      error: `Nhập sai quá nhiều lần, thử lại sau ${retryAfterSeconds} giây`,
      retryAfterSeconds,
    };
  }
}

export function pinProblem(pin: string): string | undefined {
  if (pin.length < PIN_MIN_LENGTH || pin.length > PIN_MAX_LENGTH) {
    return `ACCESS_PIN must be ${PIN_MIN_LENGTH} to ${PIN_MAX_LENGTH} characters`;
  }
  return undefined;
}
