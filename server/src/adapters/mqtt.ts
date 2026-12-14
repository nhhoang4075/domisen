// Broker thật bằng MQTT.js. Tài liệu: https://github.com/mqttjs/MQTT.js#readme

import { connect, type MqttClient } from "mqtt";
import type { Broker, Logger } from "../core/ports.ts";
import { ALL } from "../core/topics.ts";

export interface MqttOptions {
  url: string;
  username: string;
  password: string;
}

export class MqttBroker implements Broker {
  private handler: ((topic: string, payload: string, retained: boolean) => void) | undefined;
  private connectionHandler: ((connected: boolean) => void) | undefined;

  private constructor(private readonly client: MqttClient) {
    client.on("message", (topic, payload, packet) => {
      this.handler?.(topic, payload.toString("utf8"), packet.retain);
    });
    client.on("connect", () => this.connectionHandler?.(true));
    // "close" đến cả khi lần nối đầu tiên thất bại, "offline" khi đang nối mà mất.
    client.on("close", () => this.connectionHandler?.(false));
    client.on("offline", () => this.connectionHandler?.(false));
  }

  /** Nối broker và đăng ký `domisen/#`. Tự nối lại sau 2 giây khi mất kết nối. */
  static start(options: MqttOptions, log: Logger): MqttBroker {
    const client = connect(options.url, {
      username: options.username,
      password: options.password,
      clientId: `domisen-server-${Math.random().toString(16).slice(2, 8)}`,
      reconnectPeriod: 2000,
      connectTimeout: 5000,
    });
    let warned = false;
    client.on("connect", () => {
      warned = false;
      log.info(`Đã nối broker ${options.url}`);
      // Đăng ký lại mỗi lần nối, để nhận lại state retain của mọi thiết bị.
      client.subscribe(ALL, { qos: 0 }, (err) => {
        if (err) log.error(`Không đăng ký được ${ALL}`, err);
      });
    });
    client.on("error", (err) => log.error(`Lỗi MQTT: ${err.message}`));
    client.on("offline", () => {
      if (!warned) log.warn(`Mất kết nối broker ${options.url}, đang thử nối lại...`);
      warned = true;
    });
    return new MqttBroker(client);
  }

  onConnectionChange(handler: (connected: boolean) => void): void {
    this.connectionHandler = handler;
  }

  connected(): boolean {
    return this.client.connected;
  }

  publish(topic: string, payload: string, options: { retain: boolean }): void {
    this.client.publish(topic, payload, { qos: 0, retain: options.retain });
  }

  onMessage(handler: (topic: string, payload: string, retained: boolean) => void): void {
    this.handler = handler;
  }

  async close(): Promise<void> {
    await this.client.endAsync();
  }
}
