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

export const OUTCOME_MS = 700;
export type Outcome = "done" | "failed";
export type Feedback = "wait" | "done" | "fail";
const outcomes = new Map<string, Outcome>();

export function startPending(deviceId: string, onLate: (deviceId: string) => void): void {
  outcomes.delete(deviceId);
  book.start(deviceId, Date.now());
  changed();
  setTimeout(() => {
    const late = book.expire(Date.now());
    if (late.length === 0) return;
    late.forEach(onLate);
    changed();
  }, ACK_TIMEOUT_MS + 50);
}

export function settlePending(deviceId: string, outcome: Outcome = "done"): void {
  if (!book.settle(deviceId)) return;
  outcomes.set(deviceId, outcome);
  setTimeout(() => {
    if (outcomes.delete(deviceId)) changed();
  }, OUTCOME_MS);
  changed();
}

export function feedbackOf(deviceId: string): Feedback | undefined {
  const status = book.status(deviceId);
  if (status) return status === "waiting" ? "wait" : "fail";
  const outcome = outcomes.get(deviceId);
  return outcome && (outcome === "done" ? "done" : "fail");
}

export function pendingStatus(deviceId: string): PendingStatus | undefined {
  return book.status(deviceId);
}

export function subscribePending(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const pendingVersion = () => version;
