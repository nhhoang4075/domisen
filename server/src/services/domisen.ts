// Trung tâm của server, giống Hub của board: nhận tin MQTT, cập nhật trạng thái nhà, lưu số đo,
// ghi nhật ký, đẩy thay đổi cho web và chuyển lệnh từ web xuống board.
// Chỉ biết các port (Broker, Store, Clock, Logger), nên test được bằng bản giả.

import { AlertBook } from "../core/alerts.ts";
import { checkCommand, type Command } from "../core/commands.ts";
import { describeCommand, positionLabel } from "../core/describe.ts";
import { findDevice } from "../core/devices.ts";
import { House } from "../core/house.ts";
import type { Broker, Clock, Logger, Store } from "../core/ports.ts";
import * as topics from "../core/topics.ts";
import type { HouseEvent, NewEvent, ServerMessage, Snapshot } from "../core/types.ts";

/** Một thiết bị vừa báo state mới. */
export interface DeviceChange {
  deviceId: string;
  prev: Record<string, unknown> | undefined;
  next: Record<string, unknown>;
  /** Tin retain broker gửi lại lúc server mới nối: chỉ dùng để biết trạng thái, không coi là thay đổi mới. */
  retained: boolean;
  at: Date;
}

/** Ai ra lệnh, để ghi vào nhật ký. */
export type CommandSource = "web" | "rule" | "mode" | "security" | "system";

const SOURCE_LABELS: Record<CommandSource, string> = {
  web: "Web",
  rule: "Luật",
  mode: "Chế độ",
  security: "An ninh",
  system: "Máy chủ",
};

/** Phần tự động hóa gắn thêm vào server (luật, chế độ...). */
export interface Automation {
  onDeviceChange?(change: DeviceChange): void | Promise<void>;
  /** Server vừa gửi một lệnh (từ web, luật hay chế độ). Luật dùng để biết người dùng đã tự điều khiển. */
  onCommand?(deviceId: string, command: Command, source: CommandSource): void;
  /** Có tin `domisen/mode/set` (web hoặc MQTTX đổi chế độ). */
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

/** Id cảnh báo khi server mất kết nối broker. */
export const BROKER_ALERT = "broker";

export class Domisen {
  readonly house = new House();
  readonly alerts = new AlertBook();
  private readonly listeners = new Set<(message: ServerMessage) => void>();
  private readonly automations: Automation[] = [];

  constructor(private readonly deps: DomisenDeps) {}

  /** Bắt đầu nhận tin từ broker. */
  start(): void {
    this.deps.broker.onMessage((topic, payload, retained) => {
      this.handleMessage(topic, payload, retained).catch((e) =>
        this.deps.log.error(`Lỗi khi xử lý tin ${topic}`, e),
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

  /** Nghe mọi thay đổi để đẩy xuống web. Trả hàm hủy đăng ký. */
  subscribe(listener: (message: ServerMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): Snapshot {
    return this.house.snapshot(this.alerts.list());
  }

  /** Kiểm tra rồi gửi lệnh xuống board. Không đợi board trả lời: state mới sẽ đến qua MQTT. */
  /** `note`: ghi thêm vào nhật ký, ví dụ tên luật. */
  async sendCommand(deviceId: string, body: unknown, source: CommandSource, note?: string): Promise<SendResult> {
    const checked = checkCommand(deviceId, body);
    if (!checked.ok) return { ...checked, reason: "invalid" };
    if (!this.deps.broker.connected()) {
      return { ok: false, error: "máy chủ chưa nối được broker MQTT", reason: "offline" };
    }
    this.deps.broker.publish(topics.cmdTopic(deviceId), JSON.stringify(checked.command), { retain: false });
    const device = findDevice(deviceId)!;
    for (const automation of this.automations) {
      try {
        automation.onCommand?.(deviceId, checked.command, source);
      } catch (e) {
        this.deps.log.error(`Lỗi tự động hóa khi gửi lệnh ${deviceId}`, e);
      }
    }
    const who = note ? `${SOURCE_LABELS[source]} (${note})` : SOURCE_LABELS[source];
    await this.record({
      kind: "command",
      severity: "info",
      deviceId,
      message: `${who}: ${describeCommand(device, checked.command)}`,
      data: { source, command: checked.command, ...(note ? { note } : {}) },
    });
    return checked;
  }

  /** Ghi một dòng nhật ký và đẩy xuống web. Lỗi lưu không làm hỏng việc khác. */
  async record(event: Omit<NewEvent, "at"> & { at?: Date }): Promise<HouseEvent | undefined> {
    try {
      const saved = await this.deps.store.addEvent({ ...event, at: event.at ?? this.deps.clock.now() });
      this.emit({ type: "event", event: saved });
      return saved;
    } catch (e) {
      this.deps.log.error(`Không lưu được nhật ký: ${event.message}`, e);
      return undefined;
    }
  }

  /** Bật hoặc xóa một cảnh báo, đẩy danh sách mới xuống web nếu đổi. */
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
        this.deps.log.error("Lỗi khi đẩy tin xuống web", e);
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
      // mode/state là tin chính server gửi (retain), không cần đọc lại.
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

    if (parsed.channel !== "state") return;
    const state = parseObject(payload);
    if (!state) {
      this.deps.log.warn(`Bỏ qua state không phải JSON ở ${topic}: ${payload}`);
      return;
    }

    const prev = this.house.setDevice(device.id, state, at);
    this.emit({ type: "device", deviceId: device.id, state, at: at.toISOString() });
    this.updateGasAlert();

    if (!retained) {
      try {
        await this.deps.store.saveReading(device.id, state, at);
      } catch (e) {
        this.deps.log.error(`Không lưu được số đo ${device.id}`, e);
      }
      await this.recordTransition(device.id, prev, state, at);
    }

    const change: DeviceChange = { deviceId: device.id, prev, next: state, retained, at };
    for (const automation of this.automations) {
      try {
        await automation.onDeviceChange?.(change);
      } catch (e) {
        this.deps.log.error(`Lỗi tự động hóa khi ${device.id} đổi`, e);
      }
    }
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

  /** Ghi nhật ký cho những thay đổi người dùng cần biết: gas, cửa, cửa sổ. */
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
    // không phải JSON
  }
  return undefined;
}
