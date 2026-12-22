import { AlertBook } from "../core/alerts.ts";
import { checkCommand, type Command } from "../core/commands.ts";
import { describeCommand, positionLabel } from "../core/describe.ts";
import { findDevice, type DeviceInfo } from "../core/devices.ts";
import { House } from "../core/house.ts";
import type { Broker, Clock, Logger, Store } from "../core/ports.ts";
import { actorLabel, type Actor } from "../core/sessions.ts";
import * as topics from "../core/topics.ts";
import type { HouseEvent, NewEvent, ServerMessage, Snapshot } from "../core/types.ts";

export interface DeviceChange {
  deviceId: string;
  prev: Record<string, unknown> | undefined;
  next: Record<string, unknown>;
  retained: boolean;
  at: Date;
}

export type CommandSource = "web" | "rule" | "mode" | "security" | "system";

const SOURCE_LABELS: Record<CommandSource, string> = {
  web: "Web",
  rule: "Luật",
  mode: "Chế độ",
  security: "An ninh",
  system: "Máy chủ",
};

export interface Automation {
  onDeviceChange?(change: DeviceChange): void | Promise<void>;
  onCommand?(deviceId: string, command: Command, source: CommandSource): void;
  onModeSet?(payload: string): void | Promise<void>;
}

export type SendResult =
  | { ok: true; command: Command }
  | { ok: false; error: string; reason: "invalid" | "offline" };

export interface DomisenDeps {
  broker: Broker;
  store: Store;
  clock: Clock;
  log: Logger;
}

export const BROKER_ALERT = "broker";
export const ECHO_WINDOW_MS = 30_000;

export class Domisen {
  readonly house = new House();
  readonly alerts = new AlertBook();
  private readonly listeners = new Set<(message: ServerMessage) => void>();
  private readonly automations: Automation[] = [];
  private sent: { topic: string; payload: string; at: number }[] = [];

  constructor(private readonly deps: DomisenDeps) {}

  start(): void {
    this.deps.broker.onMessage((topic, payload, retained) => {
      this.handleMessage(topic, payload, retained).catch((e) =>
        this.deps.log.error(`Failed to handle message ${topic}`, e),
      );
    });
    this.deps.broker.onConnectionChange((connected) => {
      this.setAlert(
        BROKER_ALERT,
        connected ? null : { severity: "warning", message: "Máy chủ mất kết nối broker MQTT, chưa điều khiển được thiết bị. Đang thử nối lại..." },
      );
    });
  }

  use(automation: Automation): void {
    this.automations.push(automation);
  }

  subscribe(listener: (message: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): Snapshot {
    return this.house.snapshot(this.alerts.list());
  }

  async sendCommand(deviceId: string, body: unknown, source: CommandSource, note?: string, actor?: Actor): Promise<SendResult> {
    const checked = checkCommand(deviceId, body);
    if (!checked.ok) return { ...checked, reason: "invalid" };
    if (!this.deps.broker.connected()) {
      return { ok: false, error: "máy chủ chưa nối được broker MQTT", reason: "offline" };
    }
    const topic = topics.cmdTopic(deviceId);
    const payload = JSON.stringify(checked.command);
    this.sent.push({ topic, payload, at: this.deps.clock.now().getTime() });
    this.deps.broker.publish(topic, payload, { retain: false });
    const device = findDevice(deviceId)!;
    for (const automation of this.automations) {
      try {
        automation.onCommand?.(deviceId, checked.command, source);
      } catch (e) {
        this.deps.log.error(`Automation failed on command to ${deviceId}`, e);
      }
    }
    const who = actor ? actorLabel(actor) : note ? `${SOURCE_LABELS[source]} (${note})` : SOURCE_LABELS[source];
    await this.record({
      kind: "command",
      severity: "info",
      deviceId,
      message: `${who}: ${describeCommand(device, checked.command)}`,
      data: { source, command: checked.command, ...(note ? { note } : {}), ...(actor ? { actor } : {}) },
    });
    return checked;
  }

  async record(event: Omit<NewEvent, "at"> & { at?: Date }): Promise<HouseEvent | undefined> {
    try {
      const saved = await this.deps.store.addEvent({ ...event, at: event.at ?? this.deps.clock.now() });
      this.emit({ type: "event", event: saved });
      return saved;
    } catch (e) {
      this.deps.log.error(`Could not save event: ${event.message}`, e);
      return undefined;
    }
  }

  setAlert(id: string, alert: { severity: "alarm" | "warning"; message: string } | null): void {
    const changed = alert
      ? this.alerts.raise(id, alert.severity, alert.message, this.deps.clock.now())
      : this.alerts.clear(id);
    if (changed) this.emit({ type: "alerts", alerts: this.alerts.list() });
  }

  publish(topic: string, payload: string, retain: boolean): void {
    this.deps.broker.publish(topic, payload, { retain });
  }

  emit(message: ServerMessage): void {
    for (const listener of this.listeners) {
      try {
        listener(message);
      } catch (e) {
        this.deps.log.error("Could not push to the web", e);
      }
    }
  }

  async handleMessage(topic: string, payload: string, retained: boolean): Promise<void> {
    const parsed = topics.parseTopic(topic);
    if (!parsed) return;
    const at = this.deps.clock.now();

    if (parsed.kind === "node") {
      if (parsed.channel === "status") await this.handleNodeStatus(parsed.board, payload, retained, at);
      if (parsed.channel === "uptime") {
        const seconds = Number(payload);
        if (!Number.isFinite(seconds)) return;
        this.house.setNodeUptime(parsed.board, seconds, at);
        this.clearNodeAlert(parsed.board);
        this.emit({ type: "node", board: parsed.board, node: this.house.node(parsed.board) });
      }
      return;
    }

    if (parsed.kind === "mode") {
      if (parsed.channel === "set" && !retained) {
        for (const automation of this.automations) await automation.onModeSet?.(payload);
      }
      return;
    }

    const device = findDevice(parsed.deviceId);
    if (!device) return;

    if (parsed.channel === "error") {
      const error = parseObject(payload)?.error;
      await this.record({
        kind: "device-error",
        severity: "warning",
        deviceId: device.id,
        message: `${device.label} báo lỗi: ${typeof error === "string" ? error : payload}`,
      });
      return;
    }

    if (parsed.channel === "cmd") {
      if (!retained) await this.noteOutsideCommand(topic, device, payload);
      return;
    }

    if (parsed.channel !== "state") return;
    const state = parseObject(payload);
    if (!state) {
      this.deps.log.warn(`Ignoring non-JSON state on ${topic}: ${payload}`);
      return;
    }

    const prev = this.house.setDevice(device.id, state, at);
    this.emit({ type: "device", deviceId: device.id, state, at: at.toISOString() });
    this.updateGasAlert();

    if (!retained) {
      try {
        await this.deps.store.saveReading(device.id, state, at);
      } catch (e) {
        this.deps.log.error(`Could not save reading of ${device.id}`, e);
      }
      await this.recordTransition(device.id, prev, state, at);
    }

    const change: DeviceChange = { deviceId: device.id, prev, next: state, retained, at };
    for (const automation of this.automations) {
      try {
        await automation.onDeviceChange?.(change);
      } catch (e) {
        this.deps.log.error(`Automation failed when ${device.id} changed`, e);
      }
    }
  }

  private async noteOutsideCommand(topic: string, device: DeviceInfo, payload: string): Promise<void> {
    const oldest = this.deps.clock.now().getTime() - ECHO_WINDOW_MS;
    this.sent = this.sent.filter((s) => s.at >= oldest);
    const own = this.sent.findIndex((s) => s.topic === topic && s.payload === payload);
    if (own >= 0) {
      this.sent.splice(own, 1);
      return;
    }
    const checked = checkCommand(device.id, parseObject(payload));
    await this.record({
      kind: "command",
      severity: "warning",
      deviceId: device.id,
      message: `Nguồn ngoài (MQTT): ${checked.ok ? describeCommand(device, checked.command) : `lệnh lạ tới ${device.label}`}`,
      data: { source: "mqtt", payload: payload.slice(0, 500) },
    });
  }

  private async handleNodeStatus(board: string, payload: string, retained: boolean, at: Date): Promise<void> {
    const status = payload.trim();
    if (status !== "online" && status !== "offline") return;
    const prev = this.house.setNodeStatus(board, status, at);
    this.emit({ type: "node", board, node: this.house.node(board) });

    if (status === "offline") {
      this.setAlert(`node:${board}`, { severity: "warning", message: `Board ${board} mất kết nối` });
    } else {
      this.clearNodeAlert(board);
    }
    if (!retained && prev.status !== status) {
      await this.record({
        kind: "node",
        severity: status === "offline" ? "warning" : "info",
        message: status === "offline" ? `Board ${board} mất kết nối` : `Board ${board} đã kết nối`,
        data: { board, status },
      });
    }
  }

  private clearNodeAlert(board: string): void {
    if (this.alerts.has(`node:${board}`)) this.setAlert(`node:${board}`, null);
  }

  private updateGasAlert(): void {
    const gas = this.house.device("kitchen/gas");
    this.setAlert("gas", gas?.alarm === true ? { severity: "alarm", message: "Phát hiện gas trong bếp" } : null);
  }

  private async recordTransition(
    deviceId: string,
    prev: Record<string, unknown> | undefined,
    next: Record<string, unknown>,
    at: Date,
  ): Promise<void> {
    const changed = (field: string) => next[field] !== undefined && next[field] !== null && prev?.[field] !== next[field];

    if (deviceId === "kitchen/gas" && changed("alarm") && (prev !== undefined || next.alarm === true)) {
      await this.record({
        at,
        kind: "gas",
        severity: next.alarm ? "alarm" : "info",
        deviceId,
        message: next.alarm ? "Phát hiện gas trong bếp, board đã bật còi và quạt hút" : "Hết gas trong bếp",
        data: next,
      });
    }
    if (deviceId === "bedroom/window" && changed("open") && prev !== undefined) {
      await this.record({
        at,
        kind: "device",
        severity: "info",
        deviceId,
        message: next.open ? "Cửa sổ phòng ngủ mở" : "Cửa sổ phòng ngủ đóng",
      });
    }
    if (deviceId === "living/wall-button" && changed("pressed") && next.pressed === true && prev !== undefined) {
      await this.record({ at, kind: "device", severity: "info", deviceId, message: "Chạm nút trên tường ở phòng khách" });
    }
    if (deviceId === "entrance/door" && changed("position") && prev !== undefined) {
      await this.record({
        at,
        kind: "device",
        severity: "info",
        deviceId,
        message: `Cửa chính ${positionLabel(String(next.position))}`,
      });
    }
  }
}

function parseObject(payload: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(payload);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
  }
  return undefined;
}
