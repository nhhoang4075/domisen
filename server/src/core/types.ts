export type Severity = "info" | "warning" | "alarm";

export interface HouseEvent {
  id: number;
  at: string;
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

export interface ReadingPoint {
  at: string;
  value: number | null;
}

export interface DeviceSnapshot {
  state: Record<string, unknown>;
  at: string;
}

export interface NodeSnapshot {
  status: "online" | "offline" | "unknown";
  uptime: number | null;
  at: string;
  lastSeen: string | null;
}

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
  mode: string;
}

export interface Card {
  uid: string;
  name: string;
  createdAt: string;
}

export type ServerMessage =
  | ({ type: "snapshot" } & Snapshot)
  | { type: "device"; deviceId: string; state: Record<string, unknown>; at: string }
  | { type: "node"; board: string; node: NodeSnapshot }
  | { type: "event"; event: HouseEvent }
  | { type: "alerts"; alerts: Alert[] }
  | { type: "mode"; mode: string }
  | { type: "card"; uid: string; known: boolean; name: string | null; at: string };

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
