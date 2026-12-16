// Khóa PIN phía web: giữ token của server, gắn vào mọi lần gọi, và báo khi server không nhận token nữa.
// Server: docs/server.md, mục "Khóa truy cập".

const KEY = "domisen-token";

export function getToken(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    // Chế độ riêng tư có thể chặn localStorage: dùng tạm đến khi tải lại trang.
  }
}

type Listener = () => void;
const lostListeners = new Set<Listener>();

/** Gọi khi token bị server từ chối (hết hạn, đổi PIN) hoặc người dùng bấm Khóa. Trả về hàm hủy đăng ký. */
export function onAccessLost(fn: Listener): () => void {
  lostListeners.add(fn);
  return () => lostListeners.delete(fn);
}

/** Bỏ token và báo cho giao diện hiện màn nhập PIN. */
export function lock(): void {
  setToken("");
  for (const fn of [...lostListeners]) fn();
}

/** Tiêu đề gửi kèm mỗi lần gọi API, rỗng nếu chưa có token. */
export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

/** Đuôi `?token=...` cho địa chỉ WebSocket (trình duyệt không đặt được tiêu đề cho WebSocket). */
export function wsQuery(): string {
  const token = getToken();
  return token ? `?token=${encodeURIComponent(token)}` : "";
}
