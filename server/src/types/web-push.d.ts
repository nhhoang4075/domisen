// Kiểu tối thiểu cho thư viện web-push 4.0.0 (thư viện không kèm kiểu). Chỉ khai báo phần server dùng.
// Tài liệu: https://github.com/web-push-libs/web-push
declare module "web-push" {
  export interface PushSubscription {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }
  export class WebPushError extends Error {
    statusCode: number;
  }
  export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  export function sendNotification(
    subscription: PushSubscription,
    payload?: string,
    options?: { TTL?: number; urgency?: "very-low" | "low" | "normal" | "high"; timeout?: number },
  ): Promise<{ statusCode: number }>;
  export function generateRequestDetails(
    subscription: PushSubscription,
    payload?: string,
    options?: { TTL?: number; urgency?: string },
  ): { endpoint: string; method: string; headers: Record<string, string | number>; body: Uint8Array | null };
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
}
