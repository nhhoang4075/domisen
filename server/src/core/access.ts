// Khóa truy cập bằng một mã PIN dùng chung. Thuần: không biết HTTP, chỉ biết PIN, token và đồng hồ.
// Token là "<hạn>.<chữ ký>", chữ ký là HMAC-SHA256 của hạn với khóa suy ra từ PIN:
// server khởi động lại vẫn dùng được token cũ, còn đổi PIN thì mọi token cũ mất hiệu lực.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Clock } from "./ports.ts";

/** Token sống bấy nhiêu mili giây (30 ngày). */
export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Sai bấy nhiêu lần liền thì bị khóa. */
export const MAX_FAILURES = 5;
/** Thời gian khóa sau khi sai quá nhiều (mili giây). */
export const LOCK_MS = 60_000;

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

  /** `pin` rỗng hoặc không có: không khóa, ai cũng vào được. */
  constructor(
    private readonly pin: string | undefined,
    private readonly clock: Clock,
  ) {
    this.key = createHmac("sha256", "domisen-access").update(pin ?? "").digest("hex");
  }

  get required(): boolean {
    return this.pin !== undefined;
  }

  /** `who` là thứ để đếm số lần sai, thường là địa chỉ IP của người gọi. */
  login(pin: unknown, who: string): LoginResult {
    if (this.pin === undefined) return { ok: true, token: "" };
    const now = this.clock.now().getTime();
    const state = this.failures.get(who);
    if (state && state.lockedUntil > now) return this.locked(state.lockedUntil, now);

    if (typeof pin === "string" && sameText(pin, this.pin)) {
      this.failures.delete(who);
      return { ok: true, token: this.sign(now + TOKEN_TTL_MS) };
    }

    const count = (state?.count ?? 0) + 1;
    if (count >= MAX_FAILURES) {
      const lockedUntil = now + LOCK_MS;
      this.failures.set(who, { count: 0, lockedUntil });
      return this.locked(lockedUntil, now);
    }
    this.failures.set(who, { count, lockedUntil: 0 });
    return { ok: false, reason: "wrong", error: "PIN không đúng" };
  }

  /** Token còn hợp lệ không. Không khóa thì luôn hợp lệ. */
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

/** Kiểm tra PIN trong cấu hình: trả lỗi tiếng Việt, hoặc undefined nếu dùng được. */
export function pinProblem(pin: string): string | undefined {
  if (pin.length < PIN_MIN_LENGTH || pin.length > PIN_MAX_LENGTH) {
    return `ACCESS_PIN phải dài từ ${PIN_MIN_LENGTH} đến ${PIN_MAX_LENGTH} ký tự`;
  }
  return undefined;
}
