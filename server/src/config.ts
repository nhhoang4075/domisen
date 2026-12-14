// Đọc cấu hình từ biến môi trường (Bun tự nạp file server/.env).
// Thiếu cấu hình thì dừng và nói rõ thiếu gì, không âm thầm chạy với giá trị đoán.

export interface Config {
  mqttUrl: string;
  mqttUsername: string;
  mqttPassword: string;
  databaseUrl: string;
  port: number;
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
  return {
    mqttUrl: env.MQTT_URL!,
    mqttUsername: env.MQTT_USERNAME!,
    mqttPassword: env.MQTT_PASSWORD!,
    databaseUrl: env.DATABASE_URL!,
    port,
  };
}
