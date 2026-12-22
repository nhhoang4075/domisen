export const ACK_TIMEOUT_MS = 5000;

export type PendingStatus = "waiting" | "late";

export class PendingBook {
  private readonly items = new Map<string, { since: number; status: PendingStatus }>();

  start(deviceId: string, now: number): void {
    this.items.set(deviceId, { since: now, status: "waiting" });
  }

  settle(deviceId: string): boolean {
    return this.items.delete(deviceId);
  }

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

const book = new PendingBook();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};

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

export function subscribePending(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const pendingVersion = () => version;
