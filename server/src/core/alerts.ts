// Danh sách cảnh báo đang còn hiệu lực (gas, board mất kết nối...). Mỗi cảnh báo có id riêng,
// bật lại một cảnh báo đang bật thì giữ nguyên thời điểm bắt đầu.

import type { Alert, Severity } from "./types.ts";

const RANK: Record<Severity, number> = { alarm: 0, warning: 1, info: 2 };

export class AlertBook {
  private readonly alerts = new Map<string, Alert>();

  /** Trả true nếu danh sách đổi. */
  raise(id: string, severity: Severity, message: string, at: Date): boolean {
    const prev = this.alerts.get(id);
    if (prev && prev.severity === severity && prev.message === message) return false;
    this.alerts.set(id, { id, severity, message, since: prev?.since ?? at.toISOString() });
    return true;
  }

  /** Trả true nếu danh sách đổi. */
  clear(id: string): boolean {
    return this.alerts.delete(id);
  }

  has(id: string): boolean {
    return this.alerts.has(id);
  }

  /** Nặng nhất trước, cùng mức thì cũ trước. */
  list(): Alert[] {
    return [...this.alerts.values()].sort(
      (a, b) => RANK[a.severity] - RANK[b.severity] || a.since.localeCompare(b.since),
    );
  }
}
