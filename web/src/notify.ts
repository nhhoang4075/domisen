export interface Toast {
  id: number;
  message: string;
  tone: "info" | "warning" | "alarm";
}

type Listener = (toasts: Toast[]) => void;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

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

export function reportError(e: unknown): void {
  notify(e instanceof Error ? e.message : String(e), "warning");
}
