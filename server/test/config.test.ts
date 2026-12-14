import { describe, expect, test } from "bun:test";
import { ConfigError, loadConfig } from "../src/config.ts";

const BASE = {
  MQTT_URL: "mqtt://localhost:1883",
  MQTT_USERNAME: "domisen",
  MQTT_PASSWORD: "x",
  DATABASE_URL: "postgres://localhost/domisen",
};

describe("loadConfig", () => {
  test("đủ biến bắt buộc, cổng mặc định 3000, không HTTPS", () => {
    const config = loadConfig(BASE);
    expect(config.port).toBe(3000);
    expect(config.tls).toBeUndefined();
  });

  test("thiếu biến thì nói rõ thiếu gì", () => {
    expect(() => loadConfig({ ...BASE, MQTT_PASSWORD: "" })).toThrow("Thiếu cấu hình: MQTT_PASSWORD");
  });

  test("cổng sai thì dừng", () => {
    expect(() => loadConfig({ ...BASE, PORT: "abc" })).toThrow(ConfigError);
  });

  test("điền cả hai file chứng chỉ thì bật HTTPS", () => {
    const config = loadConfig({ ...BASE, TLS_CERT_FILE: "certs/cert.pem", TLS_KEY_FILE: "certs/key.pem" });
    expect(config.tls).toEqual({ certFile: "certs/cert.pem", keyFile: "certs/key.pem" });
  });

  test("để trống cả hai (như .env.example) thì chạy HTTP", () => {
    expect(loadConfig({ ...BASE, TLS_CERT_FILE: "", TLS_KEY_FILE: "" }).tls).toBeUndefined();
  });

  test("chỉ điền một trong hai file thì dừng", () => {
    expect(() => loadConfig({ ...BASE, TLS_CERT_FILE: "certs/cert.pem" })).toThrow("cả TLS_CERT_FILE và TLS_KEY_FILE");
    expect(() => loadConfig({ ...BASE, TLS_KEY_FILE: "certs/key.pem" })).toThrow(ConfigError);
  });
});
