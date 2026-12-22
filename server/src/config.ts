import { pinProblem } from "./core/access.ts";

export interface Config {
  mqttUrl: string;
  mqttUsername: string;
  mqttPassword: string;
  databaseUrl: string;
  port: number;
  tls?: { certFile: string; keyFile: string };
  accessPin?: string;
  trustProxy: boolean;
  vapid?: { subject: string; publicKey: string; privateKey: string };
}

export class ConfigError extends Error {}

const REQUIRED = ["MQTT_URL", "MQTT_USERNAME", "MQTT_PASSWORD", "DATABASE_URL"] as const;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new ConfigError(
      `Missing settings: ${missing.join(", ")}. Copy server/.env.example to server/.env and fill it in.`,
    );
  }
  const port = Number(env.PORT ?? "3000");
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new ConfigError(`PORT must be a port number from 1 to 65535, got "${env.PORT}"`);
  }
  const certFile = env.TLS_CERT_FILE || undefined;
  const keyFile = env.TLS_KEY_FILE || undefined;
  if (Boolean(certFile) !== Boolean(keyFile)) {
    throw new ConfigError("For HTTPS set both TLS_CERT_FILE and TLS_KEY_FILE, or leave both empty.");
  }
  const accessPin = env.ACCESS_PIN || undefined;
  const problem = accessPin === undefined ? undefined : pinProblem(accessPin);
  if (problem) throw new ConfigError(problem);
  if (env.REQUIRE_ACCESS_PIN === "1" && accessPin === undefined) {
    throw new ConfigError("REQUIRE_ACCESS_PIN is on: set ACCESS_PIN, or anyone who finds the address controls the house.");
  }
  const vapidKeys = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"] as const;
  const vapidSet = vapidKeys.filter((k) => env[k]);
  if (vapidSet.length > 0 && vapidSet.length < vapidKeys.length) {
    throw new ConfigError(
      `For push notifications set all of ${vapidKeys.join(", ")} (missing ${vapidKeys.filter((k) => !env[k]).join(", ")}), or leave all empty.`,
    );
  }
  return {
    mqttUrl: env.MQTT_URL!,
    mqttUsername: env.MQTT_USERNAME!,
    mqttPassword: env.MQTT_PASSWORD!,
    databaseUrl: env.DATABASE_URL!,
    port,
    trustProxy: env.TRUST_PROXY === "1",
    ...(accessPin ? { accessPin } : {}),
    ...(vapidSet.length === 3
      ? { vapid: { subject: env.VAPID_SUBJECT!, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! } }
      : {}),
    ...(certFile && keyFile ? { tls: { certFile, keyFile } } : {}),
  };
}
