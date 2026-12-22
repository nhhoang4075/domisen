import { api, post } from "./api.ts";

export type PushSupport = "ok" | "insecure" | "unsupported";

export interface PushEnv {
  secure: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
}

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

export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export const WORKER_WAIT_MS = 5000;

export class NoServiceWorkerError extends Error {
  constructor() {
    super("Service worker chưa chạy. Tải lại trang rồi thử lại.");
  }
}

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

export async function currentSubscription(): Promise<PushSubscription | null> {
  return (await workerRegistration()).pushManager.getSubscription();
}

export async function serverPushKey(): Promise<string | undefined> {
  try {
    return (await api<{ publicKey: string }>("/api/push/key")).publicKey;
  } catch (e) {
    if ((e as { status?: number }).status === 404) return undefined;
    throw e;
  }
}

export type EnableResult = "enabled" | "denied";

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

export async function syncPush(): Promise<void> {
  if (pushSupport(currentPushEnv()) !== "ok" || Notification.permission !== "granted") return;
  const subscription = await currentSubscription();
  if (subscription) await post("/api/push/subscribe", subscription.toJSON());
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await post("/api/push/unsubscribe", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

export const sendTestPush = () => post<{ delivered: number }>("/api/push/test", {});
