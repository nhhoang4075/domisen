// Thông báo đẩy phía web: kiểm tra trình duyệt có hỗ trợ không, đăng ký và hủy đăng ký với server.
// Server: docs/server.md, mục "Thông báo đẩy". Service worker nhận tin: web/public/sw.js.

import { api, post } from "./api.ts";

export type PushSupport = "ok" | "insecure" | "unsupported";

export interface PushEnv {
  secure: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
}

/** Trình duyệt dùng được Web Push không. Cần https (hoặc localhost), service worker, Push API và Notification. */
export function pushSupport(env: PushEnv): PushSupport {
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  return env.secure ? "ok" : "insecure";
}

export function currentPushEnv(): PushEnv {
  return {
    secure: globalThis.isSecureContext === true,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in globalThis,
    hasNotification: "Notification" in globalThis,
  };
}

/** Khóa công khai VAPID (base64 an toàn cho URL) sang dạng byte mà `pushManager.subscribe` cần. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Chờ service worker chạy tối đa bấy nhiêu mili giây, quá thì coi là chưa đăng ký được. */
export const WORKER_WAIT_MS = 5000;

export class NoServiceWorkerError extends Error {
  constructor() {
    super("Service worker chưa chạy. Tải lại trang rồi thử lại.");
  }
}

/** `navigator.serviceWorker.ready` chờ mãi nếu service worker chưa đăng ký được, nên không chờ quá WORKER_WAIT_MS. */
export async function workerRegistration(wait = WORKER_WAIT_MS): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoServiceWorkerError()), wait);
  });
  try {
    return await Promise.race([navigator.serviceWorker.ready, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Thiết bị này đã đăng ký chưa (có đăng ký trong trình duyệt). */
export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await workerRegistration()).pushManager.getSubscription();
}

/** Server có cấu hình thông báo đẩy không: trả khóa công khai, hoặc undefined nếu server trả 404. */
export async function serverPushKey(): Promise<string | undefined> {
  try {
    return (await api<{ publicKey: string }>("/api/push/key")).publicKey;
  } catch (e) {
    if ((e as { status?: number }).status === 404) return undefined;
    throw e;
  }
}

export type EnableResult = "enabled" | "denied";

/** Xin quyền, đăng ký với trình duyệt rồi báo cho server. */
export async function enablePush(publicKey: string): Promise<EnableResult> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const registration = await workerRegistration();
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  await post("/api/push/subscribe", subscription.toJSON());
  return "enabled";
}

/** Báo server bỏ thiết bị này rồi hủy đăng ký trong trình duyệt. */
export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await post("/api/push/unsubscribe", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

export const sendTestPush = () => post<{ delivered: number }>("/api/push/test", {});
