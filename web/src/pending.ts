// Lệnh đang chờ board trả lời. Board nhận lệnh thì luôn gửi lại state (hoặc báo lỗi ở .../error),
// nên sau ACK_TIMEOUT_MS mà chưa thấy gì nghĩa là lệnh lạc mất: board treo, mất WiFi, hoặc chưa nạp firmware.

/** Chờ board trả lời bấy nhiêu mili giây rồi mới báo "chưa trả lời". */
export const ACK_TIMEOUT_MS = 5000;

export type PendingStatus = "waiting" | "late";

/** Sổ lệnh đang chờ, không phụ thuộc React hay đồng hồ thật để test được. */
export class PendingBook {
  private readonly items = new Map<string, { since: number; status: PendingStatus }>();

  start(deviceId: string, now: number): void {
    this.items.set(deviceId, { since: now, status: "waiting" });
  }

  /** Board đã trả lời (state hoặc lỗi). Trả về true nếu thiết bị đang có lệnh chờ. */
  settle(deviceId: string): boolean {
    return this.items.delete(deviceId);
  }

  /** Đánh dấu "late" các lệnh chờ quá hạn; trả về id vừa chuyển sang "late" (mỗi lệnh chỉ báo một lần). */
  expire(now: number, timeoutMs = ACK_TIMEOUT_MS): string[] {
    const late: string[] = [];
    for (const [id, item] of this.items) {
      if (item.status === "waiting" && now - item.since >= timeoutMs) {
        item.status = "late";
        late.push(id);
      }
    }
    return late;
  }

  status(deviceId: string): PendingStatus | undefined {
    return this.items.get(deviceId)?.status;
  }

  clear(): void {
    this.items.clear();
  }
}

// Một sổ dùng chung cho cả trang, kèm danh sách người nghe để React vẽ lại.
const book = new PendingBook();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};

/** Gọi khi gửi lệnh xong. `onLate` chạy một lần nếu board không trả lời kịp. */
export function startPending(deviceId: string, onLate: (deviceId: string) => void): void {
  book.start(deviceId, Date.now());
  changed();
  setTimeout(() => {
    const late = book.expire(Date.now());
    if (late.length === 0) return;
    late.forEach(onLate);
    changed();
  }, ACK_TIMEOUT_MS + 50);
}

export function settlePending(deviceId: string): void {
  if (book.settle(deviceId)) changed();
}

export function pendingStatus(deviceId: string): PendingStatus | undefined {
  return book.status(deviceId);
}

/** Cho useSyncExternalStore. */
export function subscribePending(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const pendingVersion = () => version;
