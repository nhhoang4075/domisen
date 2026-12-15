// Hỏi lại trước những việc khó rút lại: mở cửa chính, tắt chống trộm.
// Hàm thuần trả về câu hỏi (hoặc null nếu không cần hỏi) để test được; ask() mới hỏi người dùng qua popup.

const DOOR = "entrance/door";

/** Câu hỏi trước khi gửi lệnh tới thiết bị, null nếu cứ gửi. */
export function commandConfirm(deviceId: string, command: Record<string, unknown>): string | null {
  if (deviceId === DOOR && command.position === "open") return "Mở cửa chính? Cửa mở thì ai ở ngoài cũng vào được.";
  return null;
}

/** Câu hỏi trước khi đổi chế độ. `current` là chế độ đang chạy, không biết thì để undefined. */
export function modeConfirm(current: string | undefined, next: string): string | null {
  if (current === next) return null;
  const disarm = current === "away";
  if (next === "home") {
    return disarm ? "Chuyển sang Về nhà: tắt chống trộm và mở cửa chính. Tiếp tục?" : "Chế độ Về nhà sẽ mở cửa chính. Tiếp tục?";
  }
  if (disarm) return "Rời chế độ Vắng nhà sẽ tắt chống trộm. Tiếp tục?";
  return null;
}

/** Chữ trên nút đồng ý khi đổi chế độ: ghi việc sẽ xảy ra thay vì "OK". */
export function modeConfirmLabel(current: string | undefined, next: string): string {
  if (next !== "home") return "Tắt chống trộm";
  return current === "away" ? "Tắt báo động, mở cửa" : "Mở cửa";
}

/** Câu hỏi đang chờ người bấm; popup (components/ConfirmDialog.tsx) hiện nó ra. */
export interface Question {
  message: string;
  confirmLabel: string;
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

/**
 * Hỏi người dùng. Không có câu hỏi thì đồng ý luôn. Chưa có popup nào nghe thì chỉ đồng ý khi ở ngoài trình duyệt
 * (test, render ở server); trong trình duyệt thì không làm, để không mở cửa mà chưa ai được hỏi.
 */
export function ask(message: string | null, confirmLabel = "Đồng ý"): Promise<boolean> {
  if (message === null) return Promise.resolve(true);
  if (listeners.size === 0) return Promise.resolve(typeof window === "undefined");
  current?.answer(false);
  return new Promise((resolve) => {
    const question: Question = {
      message,
      confirmLabel,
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
