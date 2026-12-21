// Lối tắt chế độ trên màn hình chính điện thoại: manifest.webmanifest trỏ tới `/?mode=sleep`...
// Mở lối tắt chỉ hiện hộp xác nhận, không tự đổi chế độ: một đường dẫn ai đó gửi tới không được phép mở cửa nhà.

import { post } from "./api.ts";
import { ask } from "./confirm.ts";
import { isModeId, modeLabel, modeSentence, type ModeId } from "./modes.ts";
import { reportError } from "./notify.ts";

/** Chế độ được xin trong `?mode=...`, hoặc null nếu không có hay không hợp lệ. */
export function modeFromSearch(search: string): ModeId | null {
  const value = new URLSearchParams(search).get("mode");
  return isModeId(value) ? value : null;
}

/** Đọc `?mode=` một lần: dọn khỏi địa chỉ (tải lại trang không hỏi lại), hỏi xác nhận rồi mới đổi chế độ. */
export function runShortcut(): void {
  const mode = modeFromSearch(location.search);
  if (!new URLSearchParams(location.search).has("mode")) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (!mode) return;
  void ask(`Chuyển sang ${modeLabel(mode)}? ${modeSentence(mode)}`).then((ok) => {
    if (ok) post("/api/mode", { mode }).catch(reportError);
  });
}
