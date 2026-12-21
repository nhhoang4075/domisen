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

/** Một điểm của biểu đồ một số đo (gas, ánh sáng...): trung bình trong một khoảng, null nếu cảm biến lỗi. */
export interface ReadingPoint {
  at: string;
  value: number | null;
}

export interface DeviceSnapshot {
  state: Record<string, unknown>;
  /** Lúc server nhận state này (ISO). */
  at: string;
}

export interface NodeSnapshot {
  status: "online" | "offline" | "unknown";
  uptime: number | null;
  /** Lúc status đổi gần nhất. */
  at: string;
  /** Lần cuối nhận tin của chính board này (status online hoặc uptime). Chưa thấy lần nào thì null. */
  lastSeen: string | null;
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
  /** Chế độ hiện tại: home, sleep, guest, away. */
  mode: string;
}

/** Thẻ từ được phép mở cửa. */
export interface Card {
  uid: string;
  name: string;
  createdAt: string;
}

/** Tin server đẩy xuống web qua WebSocket. */
export type ServerMessage =
  | ({ type: "snapshot" } & Snapshot)
  | { type: "device"; deviceId: string; state: Record<string, unknown>; at: string }
  | { type: "node"; board: string; node: NodeSnapshot }
  | { type: "event"; event: HouseEvent }
  | { type: "alerts"; alerts: Alert[] }
  | { type: "mode"; mode: string }
  | { type: "card"; uid: string; known: boolean; name: string | null; at: string };

/** Một thiết bị đã bật thông báo đẩy (dữ liệu trình duyệt đưa khi đăng ký Web Push). */
export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
