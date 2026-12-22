import * as webpush from "web-push";
import type { PushSender } from "../core/ports.ts";
import type { PushSubscription } from "../core/types.ts";

export interface VapidConfig {
  subject: string;
  publicKey: string;
  privateKey: string;
}

const TTL_SECONDS = 60 * 60;
const TIMEOUT_MS = 10_000;

type SendFn = (subscription: PushSubscription, payload: string, options: { TTL: number; urgency: "high"; timeout: number }) => Promise<unknown>;

export class WebPushSender implements PushSender {
  constructor(
    private readonly vapid: VapidConfig,
    private readonly sendFn: SendFn = (sub, payload, options) => webpush.sendNotification(sub, payload, options),
  ) {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  }

  get publicKey(): string {
    return this.vapid.publicKey;
  }

  async send(subscription: PushSubscription, payload: string) {
    try {
      await this.sendFn(subscription, payload, { TTL: TTL_SECONDS, urgency: "high", timeout: TIMEOUT_MS });
      return { ok: true as const };
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return { ok: false as const, gone: status === 404 || status === 410, error: e instanceof Error ? e.message : String(e) };
    }
  }
}
