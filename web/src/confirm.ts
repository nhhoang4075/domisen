const DOOR = "entrance/door";
const CLOTHESLINE = "balcony/clothesline";

export function commandConfirm(deviceId: string, command: Record<string, unknown>, raining = false): string | null {
  if (deviceId === DOOR && command.position === "open") return "Mở cửa chính? Cửa mở thì ai ở ngoài cũng vào được.";
  if (deviceId === CLOTHESLINE && command.position === "out" && raining) return "Trời đang mưa, vẫn đưa giàn phơi ra? Đồ phơi sẽ bị ướt.";
  return null;
}

export function modeConfirm(current: string | undefined, next: string): string | null {
  if (current === next) return null;
  const disarm = current === "away";
  if (next === "home") {
    return disarm ? "Chuyển sang Về nhà: tắt chống trộm và mở cửa chính. Tiếp tục?" : "Chế độ Về nhà sẽ mở cửa chính. Tiếp tục?";
  }
  if (disarm) return "Rời chế độ Vắng nhà sẽ tắt chống trộm. Tiếp tục?";
  return null;
}

export interface Question {
  message: string;
  answer(ok: boolean): void;
}

type Listener = (question: Question | null) => void;

let current: Question | null = null;
const listeners = new Set<Listener>();
const changed = () => listeners.forEach((l) => l(current));

export function onQuestion(listener: Listener): () => void {
  listeners.add(listener);
  listener(current);
  return () => listeners.delete(listener);
}

export function ask(message: string | null): Promise<boolean> {
  if (message === null) return Promise.resolve(true);
  if (listeners.size === 0) return Promise.resolve(typeof window === "undefined");
  current?.answer(false);
  return new Promise((resolve) => {
    const question: Question = {
      message,
      answer(ok) {
        if (current !== question) return;
        current = null;
        changed();
        resolve(ok);
      },
    };
    current = question;
    changed();
  });
}

export function splitQuestion(message: string): [title: string, body: string] {
  const i = message.indexOf("? ");
  return i > 0 ? [message.slice(0, i + 1), message.slice(i + 2)] : [message, ""];
}
