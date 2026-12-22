import { describe, expect, test } from "bun:test";
import { ConfigError, loadConfig } from "../src/config.ts";

const BASE = {
  MQTT_URL: "mqtt://localhost:1883",
  MQTT_USERNAME: "domisen",
  MQTT_PASSWORD: "x",
  DATABASE_URL: "postgres://localhost/domisen",
};

describe("loadConfig", () => {
  test("all required values, port 3000 by default, no HTTPS", () => {
    const config = loadConfig(BASE);
    expect(config.port).toBe(3000);
    expect(config.tls).toBeUndefined();
  });

  test("missing values are named", () => {
    expect(() => loadConfig({ ...BASE, MQTT_PASSWORD: "" })).toThrow("Missing settings: MQTT_PASSWORD");
  });

  test("a public deployment refuses to start without a PIN", () => {
    expect(() => loadConfig({ ...BASE, REQUIRE_ACCESS_PIN: "1" })).toThrow("set ACCESS_PIN");
    expect(loadConfig({ ...BASE, REQUIRE_ACCESS_PIN: "1", ACCESS_PIN: "123456" }).accessPin).toBe("123456");
    expect(loadConfig(BASE).trustProxy).toBe(false);
    expect(loadConfig({ ...BASE, TRUST_PROXY: "1" }).trustProxy).toBe(true);
  });

  test("a bad port stops", () => {
    expect(() => loadConfig({ ...BASE, PORT: "abc" })).toThrow(ConfigError);
  });

  test("both certificate files enable HTTPS", () => {
    const config = loadConfig({ ...BASE, TLS_CERT_FILE: "certs/cert.pem", TLS_KEY_FILE: "certs/key.pem" });
    expect(config.tls).toEqual({ certFile: "certs/cert.pem", keyFile: "certs/key.pem" });
  });

  test("both empty (as in .env.example) runs HTTP", () => {
    expect(loadConfig({ ...BASE, TLS_CERT_FILE: "", TLS_KEY_FILE: "" }).tls).toBeUndefined();
  });

  test("only one of the two files stops", () => {
    expect(() => loadConfig({ ...BASE, TLS_CERT_FILE: "certs/cert.pem" })).toThrow("both TLS_CERT_FILE and TLS_KEY_FILE");
    expect(() => loadConfig({ ...BASE, TLS_KEY_FILE: "certs/key.pem" })).toThrow(ConfigError);
  });
});
