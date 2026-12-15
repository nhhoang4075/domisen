// Thông báo ngắn ở góc màn hình (lỗi khi gửi lệnh, luật vừa báo tin...).

export interface Toast {
  id: number;
  message: string;
  tone: "info" | "warning" | "alarm";
}

type Listener = (toasts: Toast[]) => void;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

/** Thông báo tự ẩn sau bấy nhiêu mili giây. */
export const TOAST_MS = 5000;

export function notify(message: string, tone: Toast["tone"] = "info"): void {
  const toast = { id: nextId++, message, tone };
  toasts = [...toasts.slice(-3), toast];
  listeners.forEach((l) => l(toasts));
  setTimeout(() => dismiss(toast.id), TOAST_MS);
}

export function dismiss(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  listeners.forEach((l) => l(toasts));
}

export function onToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener(toasts);
  return () => listeners.delete(listener);
}

/** Báo lỗi của một việc bất đồng bộ (gửi lệnh, lưu cài đặt). */
export function reportError(e: unknown): void {
  notify(e instanceof Error ? e.message : String(e), "warning");
}
