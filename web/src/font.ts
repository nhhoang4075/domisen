// Kiểu chữ của giao diện: Geist (nhúng sẵn, xem src/fonts) hoặc chữ mặc định của máy. Lựa chọn được nhớ trên từng trình duyệt.

import { useSyncExternalStore } from "react";

export type FontChoice = "geist" | "system";

export const FONT_LABELS: Record<FontChoice, string> = { geist: "Geist", system: "Hệ thống" };

const KEY = "domisen-font";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Trình duyệt chặn lưu trữ (chế độ riêng tư) thì truy cập `localStorage` cũng ném lỗi, nên bọc hết trong try. */
export function loadFont(storage?: Store): FontChoice {
  try {
    return (storage ?? localStorage).getItem(KEY) === "system" ? "system" : "geist";
  } catch {
    return "geist";
  }
}

export function saveFont(font: FontChoice, storage?: Store): void {
  try {
    if (font === "geist") (storage ?? localStorage).removeItem(KEY);
    else (storage ?? localStorage).setItem(KEY, font);
  } catch {
    // Không lưu được thì lần mở sau dùng Geist.
  }
}

/** styles.css đọc `data-font` trên thẻ <html>; không có thì dùng Geist. */
export function applyFont(font: FontChoice, root: { dataset: Record<string, string | undefined> } = document.documentElement): void {
  if (font === "geist") delete root.dataset.font;
  else root.dataset.font = font;
}

const listeners = new Set<() => void>();
let chosen: FontChoice | undefined;

export const currentFont = (): FontChoice => (chosen ??= loadFont());

export function chooseFont(next: FontChoice): void {
  chosen = next;
  saveFont(next);
  applyFont(next);
  listeners.forEach((l) => l());
}

const subscribeFont = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useFont = (): FontChoice => useSyncExternalStore(subscribeFont, currentFont, () => "geist");
