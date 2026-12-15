// Kiểu dữ liệu dùng chung giữa server và web (web import file này, chỉ lấy kiểu).

export type Severity = "info" | "warning" | "alarm";

/** Một dòng nhật ký. */
export interface HouseEvent {
  id: number;
  /** ISO 8601. */
  at: string;
  /** Loại sự kiện: gas, node, command, device, device-error... */
  kind: string;
  severity: Severity;
  deviceId: string | null;
  message: string;
  data: unknown;
}

export type NewEvent = Omit<HouseEvent, "id" | "at" | "deviceId" | "data"> & {
  at: Date;
  deviceId?: string | null;
  data?: unknown;
};

export interface ClimatePoint {
  at: string;
  temp: number | null;
  humidity: number | null;
}

export interface DeviceSnapshot {
  state: Record<string, unknown>;
  /** Lúc server nhận state này (ISO). */
  at: string;
}

export interface NodeSnapshot {
  status: "online" | "offline" | "unknown";
  uptime: number | null;
  at: string;
}

/** Cảnh báo đang còn hiệu lực, hiện ở đầu dashboard. */
export interface Alert {
  id: string;
  severity: Severity;
  message: string;
  since: string;
}

export interface Snapshot {
  devices: Record<string, DeviceSnapshot>;
  nodes: Record<string, NodeSnapshot>;
  alerts: Alert[];
}

/** Tin server đẩy xuống web qua WebSocket. */
export type ServerMessage =
  | ({ type: "snapshot" } & Snapshot)
  | { type: "device"; deviceId: string; state: Record<string, unknown>; at: string }
  | { type: "node"; board: string; node: NodeSnapshot }
  | { type: "event"; event: HouseEvent }
  | { type: "alerts"; alerts: Alert[] };
