// Gửi Web Push bằng thư viện web-push 4.0.0 (mã hóa theo RFC 8291, ký VAPID).
// Tài liệu: https://github.com/web-push-libs/web-push
import * as webpush from "web-push";
import type { PushSender } from "../core/ports.ts";
import type { PushSubscription } from "../core/types.ts";

export interface VapidConfig {
  /** `mailto:` hoặc `https:`; dịch vụ push dùng để liên lạc khi có sự cố. */
  subject: string;
  publicKey: string;
  privateKey: string;
}

/** Thông báo sống tối đa bấy nhiêu giây ở dịch vụ push nếu điện thoại đang tắt máy. */
const TTL_SECONDS = 60 * 60;
const TIMEOUT_MS = 10_000;

type SendFn = (subscription: PushSubscription, payload: string, options: { TTL: number; urgency: "high"; timeout: number }) => Promise<unknown>;

export class WebPushSender implements PushSender {
  /**
   * Ném lỗi nếu khóa hoặc subject sai (ví dụ subject không phải mailto: hoặc https:).
   * `sendFn` chỉ để test đổi cách gửi; mặc định gọi thư viện web-push.
   */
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
