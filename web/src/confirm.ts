// Hỏi lại trước những việc khó rút lại: mở cửa chính, tắt chống trộm.
// Hàm thuần trả về câu hỏi (hoặc null nếu không cần hỏi) để test được; ask() mới gọi hộp thoại của trình duyệt.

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

/** Hỏi người dùng; ngoài trình duyệt (test, render ở server) thì coi như đồng ý. */
export function ask(question: string | null): boolean {
  if (question === null) return true;
  return typeof window === "undefined" || typeof window.confirm !== "function" ? true : window.confirm(question);
}
