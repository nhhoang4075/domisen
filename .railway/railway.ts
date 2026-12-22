import { defineRailway, github, preserve, project, service } from "railway/iac";

export const partial = "domisen";

const REPOSITORY = "nhhoang4075/domisen";
const REGION = "asia-southeast1-eqsg3a";
const WEB_PORT = 3000;
const MQTT_PORT = 1883;
const MQTT_TLS_PORT = 8883;

const source = () => github(REPOSITORY, { branch: "main", checkSuites: false });

const ref = (service: string, variable: string) => `\${{${service}.${variable}}}`;

const alwaysOn = (memoryGB: number) => ({
  sleepApplication: false,
  restartPolicyType: "ON_FAILURE" as const,
  restartPolicyMaxRetries: 10,
  overlapSeconds: 0,
  limitOverride: { containers: { cpu: 1, memoryBytes: memoryGB * 1_000_000_000 } },
});

export default defineRailway(() => {
  const mosquitto = service("mosquitto", {
    source: source(),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "broker/Dockerfile",
      watchPatterns: ["broker/Dockerfile", "broker/railway.conf", "broker/start.sh"],
    },
    deploy: alwaysOn(0.5),
    tcp: [MQTT_TLS_PORT],
    variables: {
      MQTT_USERNAME: "domisen",
      MQTT_PASSWORD: preserve(),
      MQTT_TLS_CERT: preserve(),
      MQTT_TLS_KEY: preserve(),
    },
    replicas: { [REGION]: 1 },
  });

  const server = service("server", {
    source: source(),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "server/Dockerfile",
      watchPatterns: [
        "server/**",
        "web/**",
        "package.json",
        "bun.lock",
        ".dockerignore",
        "!**/test/**",
        "!**/*.md",
      ],
    },
    deploy: {
      ...alwaysOn(1),
      healthcheckPath: "/api/health",
      healthcheckTimeout: 120,
      drainingSeconds: 10,
    },
    variables: {
      PORT: String(WEB_PORT),
      TZ: "Asia/Ho_Chi_Minh",
      TRUST_PROXY: "1",
      REQUIRE_ACCESS_PIN: "1",
      DATABASE_URL: ref("Postgres", "DATABASE_URL"),
      MQTT_URL: `mqtt://${ref("mosquitto", "RAILWAY_PRIVATE_DOMAIN")}:${MQTT_PORT}`,
      MQTT_USERNAME: ref("mosquitto", "MQTT_USERNAME"),
      MQTT_PASSWORD: ref("mosquitto", "MQTT_PASSWORD"),
      ACCESS_PIN: preserve(),
      VAPID_PUBLIC_KEY: preserve(),
      VAPID_PRIVATE_KEY: preserve(),
      VAPID_SUBJECT: preserve(),
    },
    replicas: { [REGION]: 1 },
  });

  return project("domisen", {
    resources: [mosquitto, server],
  });
});
