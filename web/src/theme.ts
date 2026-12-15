// Giao diện sáng, tối hoặc theo cài đặt máy. Lựa chọn được nhớ trên từng trình duyệt.

export type Theme = "auto" | "light" | "dark";

const KEY = "domisen-theme";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Trình duyệt chặn lưu trữ (chế độ riêng tư) thì truy cập `localStorage` cũng ném lỗi, nên bọc hết trong try. */
export function loadTheme(storage?: Store): Theme {
  try {
    const value = (storage ?? localStorage).getItem(KEY);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    return "auto";
  }
}

export function saveTheme(theme: Theme, storage?: Store): void {
  try {
    if (theme === "auto") (storage ?? localStorage).removeItem(KEY);
    else (storage ?? localStorage).setItem(KEY, theme);
  } catch {
    // Không lưu được thì lần mở sau theo máy.
  }
}

/** styles.css đọc `data-theme` trên thẻ <html>; không có thì theo `prefers-color-scheme`. */
export function applyTheme(theme: Theme, root: { dataset: Record<string, string | undefined> } = document.documentElement): void {
  if (theme === "auto") delete root.dataset.theme;
  else root.dataset.theme = theme;
}
