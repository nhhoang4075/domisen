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

  private constructor(
    private readonly client: MqttClient,
    private readonly log: Logger,
  ) {
    client.on("message", (topic, payload, packet) => {
      this.handler?.(topic, payload.toString("utf8"), packet.retain);
    });
    client.on("connect", () => this.connectionHandler?.(true));
    client.on("close", () => this.connectionHandler?.(false));
    client.on("offline", () => this.connectionHandler?.(false));
  }

  static start(options: MqttOptions, log: Logger): MqttBroker {
    const client = connect(options.url, {
      username: options.username,
      password: options.password,
      clientId: `domisen-server-${Math.random().toString(16).slice(2, 8)}`,
      reconnectPeriod: 2000,
      connectTimeout: 5000,
    });
    const broker = new MqttBroker(client, log);
    let warned = false;
    client.on("connect", () => {
      warned = false;
      log.info(`Connected to broker ${options.url}`);
      broker.subscribe();
    });
    client.on("error", (err) => log.error(`MQTT error: ${err.message}`));
    client.on("offline", () => {
      if (!warned) log.warn(`Lost broker ${options.url}, reconnecting...`);
      warned = true;
    });
    return broker;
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
    this.subscribe();
  }

  private subscribe(): void {
    if (!this.handler || !this.client.connected) return;
    this.client.subscribe(ALL, { qos: 0 }, (err) => {
      if (err) this.log.error(`Could not subscribe to ${ALL}`, err);
    });
  }

  async close(): Promise<void> {
    await this.client.endAsync();
  }
}
