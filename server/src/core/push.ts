// Thông báo đẩy: kiểm tra dữ liệu đăng ký từ trình duyệt và soạn nội dung thông báo. Thuần, không biết mạng.

import type { Alert, PushSubscription } from "./types.ts";

/**
 * Chỉ nhận địa chỉ của các dịch vụ push thật của trình duyệt. Server sẽ gửi yêu cầu tới `endpoint`,
 * nên nếu nhận địa chỉ tùy ý thì ai có token cũng bắt được server gọi tới địa chỉ bất kỳ.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Opera, Samsung Internet (Android)
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // Edge cũ trên Windows
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari, iPhone, iPad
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

/** Kiểm tra thân yêu cầu đăng ký (đúng dạng `PushSubscription.toJSON()` của trình duyệt). */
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

/** Nội dung thông báo gửi cho thiết bị (service worker đọc, xem web/public/sw.js). */
export interface PushPayload {
  title: string;
  body: string;
  /** Cùng `tag` thì thông báo mới thay thông báo cũ thay vì chồng lên. */
  tag: string;
}

export const alertPayload = (alert: Alert): PushPayload => ({
  title: alert.severity === "alarm" ? "Domisen: báo động" : "Domisen",
  body: alert.message,
  tag: alert.id,
});

export const TEST_PAYLOAD: PushPayload = { title: "Domisen", body: "Thông báo thử: thiết bị này đã nhận được thông báo.", tag: "test" };
