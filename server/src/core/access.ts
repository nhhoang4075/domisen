import { createHmac, timingSafeEqual } from "node:crypto";
import type { Clock } from "./ports.ts";

export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_FAILURES = 5;
export const LOCK_MS = 60_000;
export const MAX_TOTAL_FAILURES = 30;
export const TOTAL_WINDOW_MS = 10 * 60_000;

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 32;

const sameText = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export type LoginResult =
  | { ok: true; token: string }
  | { ok: false; reason: "wrong"; error: string }
  | { ok: false; reason: "locked"; error: string; retryAfterSeconds: number };

export class Access {
  private readonly key: string;
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>();

  private recent: number[] = [];

  constructor(
    private readonly pin: string | undefined,
    private readonly clock: Clock,
  ) {
    this.key = createHmac("sha256", "domisen-access").update(pin ?? "").digest("hex");
  }

  get required(): boolean {
    return this.pin !== undefined;
  }

  login(pin: unknown, who: string): LoginResult {
    if (this.pin === undefined) return { ok: true, token: "" };
    const now = this.clock.now().getTime();
    const state = this.failures.get(who);
    if (state && state.lockedUntil > now) return this.locked(state.lockedUntil, now);
    this.recent = this.recent.filter((at) => at > now - TOTAL_WINDOW_MS);
    if (this.recent.length >= MAX_TOTAL_FAILURES) return this.locked(this.recent[0]! + TOTAL_WINDOW_MS, now);

    if (typeof pin === "string" && sameText(pin, this.pin)) {
      this.failures.delete(who);
      return { ok: true, token: this.sign(now + TOKEN_TTL_MS) };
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

  check(token: string | undefined | null): boolean {
    if (this.pin === undefined) return true;
    if (!token) return false;
    const dot = token.indexOf(".");
    if (dot < 1) return false;
    const expires = Number(token.slice(0, dot));
    if (!Number.isFinite(expires) || expires <= this.clock.now().getTime()) return false;
    return sameText(token, this.sign(expires));
  }

  private sign(expires: number): string {
    const signature = createHmac("sha256", this.key).update(String(expires)).digest("hex");
    return `${expires}.${signature}`;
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
