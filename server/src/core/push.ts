import type { Alert, PushSubscription } from "./types.ts";

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
];

export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname));
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

export type SubscriptionCheck = { ok: true; subscription: PushSubscription } | { ok: false; error: string };

export function checkSubscription(body: unknown): SubscriptionCheck {
  const b = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (typeof b?.endpoint !== "string" || b.endpoint.length > 2048 || !isPushEndpoint(b.endpoint)) {
    return { ok: false, error: "endpoint phải là địa chỉ https của dịch vụ push trình duyệt (Chrome, Firefox, Safari, Edge)" };
  }
  const { p256dh, auth } = b.keys ?? {};
  if (typeof p256dh !== "string" || !BASE64URL.test(p256dh) || p256dh.length > 200) return { ok: false, error: "keys.p256dh không hợp lệ" };
  if (typeof auth !== "string" || !BASE64URL.test(auth) || auth.length > 100) return { ok: false, error: "keys.auth không hợp lệ" };
  return { ok: true, subscription: { endpoint: b.endpoint, keys: { p256dh, auth } } };
}

export interface PushPayload {
  title: string;
  body: string;
  tag: string;
}

export const alertPayload = (alert: Alert): PushPayload => ({
  title: alert.severity === "alarm" ? "Domisen: báo động" : "Domisen",
  body: alert.message,
  tag: `${alert.id}:${alert.since}`,
});

export const testPayload = (at: Date): PushPayload => ({
  title: "Domisen",
  body: "Thông báo thử: thiết bị này đã nhận được thông báo.",
  tag: `test:${at.toISOString()}`,
});

export const loginPayload = (name: string, ip: string, at: Date): PushPayload => ({
  title: "Domisen: đăng nhập mới",
  body: `${name} vừa đăng nhập (IP ${ip}). Không phải bạn thì vào Cài đặt đăng xuất thiết bị đó rồi đổi PIN.`,
  tag: `login:${at.toISOString()}`,
});

export const pinChangedPayload = (name: string, ip: string, at: Date): PushPayload => ({
  title: "Domisen: PIN vừa được đổi",
  body: `${name} vừa đổi PIN (IP ${ip}). Không phải bạn thì đặt lại ACCESS_PIN trên máy chủ.`,
  tag: `pin:${at.toISOString()}`,
});
