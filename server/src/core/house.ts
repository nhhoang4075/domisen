// Trạng thái hiện tại của cả nhà trong bộ nhớ: state mới nhất của từng thiết bị và từng board.
// Thuần: không gửi tin, không lưu, chỉ ghi nhớ và trả về giá trị cũ để bên gọi so sánh.

import type { Alert, DeviceSnapshot, NodeSnapshot, Snapshot } from "./types.ts";
import { BOARDS } from "./devices.ts";

export class House {
  private readonly devices = new Map<string, DeviceSnapshot>();
  private readonly nodes = new Map<string, NodeSnapshot>();
  /** Chế độ hiện tại (do server quyết định, xem services/modes.ts). */
  mode = "home";

  device(id: string): Record<string, unknown> | undefined {
    return this.devices.get(id)?.state;
  }

  /** Ghi state mới, trả về state cũ (undefined nếu chưa từng có). */
  setDevice(id: string, state: Record<string, unknown>, at: Date): Record<string, unknown> | undefined {
    const prev = this.devices.get(id)?.state;
    this.devices.set(id, { state, at: at.toISOString() });
    return prev;
  }

  node(board: string): NodeSnapshot {
    return this.nodes.get(board) ?? { status: "unknown", uptime: null, at: new Date(0).toISOString(), lastSeen: null };
  }

  setNodeStatus(board: string, status: "online" | "offline", at: Date): NodeSnapshot {
    const prev = this.node(board);
    // Mất kết nối thì uptime không còn đúng nữa.
    const uptime = status === "offline" ? null : prev.uptime;
    // Tin "offline" là do broker gửi thay board (last will), nên không tính là board vừa gửi tin.
    const lastSeen = status === "online" ? at.toISOString() : prev.lastSeen;
    this.nodes.set(board, { status, uptime, at: at.toISOString(), lastSeen });
    return prev;
  }

  setNodeUptime(board: string, uptime: number, at: Date): void {
    const prev = this.node(board);
    // Board gửi uptime chỉ khi đang nối broker, nên có uptime nghĩa là online (kể cả khi server khởi động sau board).
    this.nodes.set(board, {
      status: "online",
      uptime,
      at: prev.status === "online" ? prev.at : at.toISOString(),
      lastSeen: at.toISOString(),
    });
  }

  snapshot(alerts: Alert[]): Snapshot {
    const nodes: Record<string, NodeSnapshot> = {};
    for (const board of BOARDS) nodes[board] = this.node(board);
    return { devices: Object.fromEntries(this.devices), nodes, alerts, mode: this.mode };
  }
}
