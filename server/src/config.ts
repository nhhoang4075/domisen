// Đọc cấu hình từ biến môi trường (Bun tự nạp file server/.env).
// Thiếu cấu hình thì dừng và nói rõ thiếu gì, không âm thầm chạy với giá trị đoán.

import { pinProblem } from "./core/access.ts";

export interface Config {
  mqttUrl: string;
  mqttUsername: string;
  mqttPassword: string;
  databaseUrl: string;
  port: number;
  /** Có thì server chạy HTTPS (cần để cài app trên điện thoại và dùng micro qua IP). */
  tls?: { certFile: string; keyFile: string };
  /** Có thì web và API đòi nhập PIN này. Không có thì ai vào được địa chỉ cũng điều khiển được. */
  accessPin?: string;
  /** Có thì server gửi thông báo đẩy về điện thoại. Tạo khóa: `bunx web-push generate-vapid-keys`. */
  vapid?: { subject: string; publicKey: string; privateKey: string };
}

export class ConfigError extends Error {}

const REQUIRED = ["MQTT_URL", "MQTT_USERNAME", "MQTT_PASSWORD", "DATABASE_URL"] as const;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new ConfigError(
      `Thiếu cấu hình: ${missing.join(", ")}. Sao server/.env.example thành server/.env rồi điền giá trị.`,
    );
  }
  const port = Number(env.PORT ?? "3000");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new ConfigError(`PORT phải là số cổng từ 1 đến 65535, đang là "${env.PORT}"`);
  }
  const certFile = env.TLS_CERT_FILE || undefined;
  const keyFile = env.TLS_KEY_FILE || undefined;
  if (Boolean(certFile) !== Boolean(keyFile)) {
    throw new ConfigError("Muốn chạy HTTPS thì điền cả TLS_CERT_FILE và TLS_KEY_FILE, không thì bỏ trống cả hai.");
  }
  const accessPin = env.ACCESS_PIN || undefined;
  const problem = accessPin === undefined ? undefined : pinProblem(accessPin);
  if (problem) throw new ConfigError(problem);
  const vapidKeys = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"] as const;
  const vapidSet = vapidKeys.filter((k) => env[k]);
  if (vapidSet.length > 0 && vapidSet.length < vapidKeys.length) {
    throw new ConfigError(
      `Muốn bật thông báo đẩy thì điền cả ba: ${vapidKeys.join(", ")} (đang thiếu ${vapidKeys.filter((k) => !env[k]).join(", ")}), không thì bỏ trống cả ba.`,
    );
  }
  return {
    mqttUrl: env.MQTT_URL!,
    mqttUsername: env.MQTT_USERNAME!,
    mqttPassword: env.MQTT_PASSWORD!,
    databaseUrl: env.DATABASE_URL!,
    port,
    ...(accessPin ? { accessPin } : {}),
    ...(vapidSet.length === 3
      ? { vapid: { subject: env.VAPID_SUBJECT!, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! } }
      : {}),
    ...(certFile && keyFile ? { tls: { certFile, keyFile } } : {}),
  };
}
