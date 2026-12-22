export type Theme = "auto" | "light" | "dark";

const KEY = "domisen-theme";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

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
  }
}

export function applyTheme(theme: Theme, root: { dataset: Record<string, string | undefined> } = document.documentElement): void {
  if (theme === "auto") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

const listeners = new Set<() => void>();
let chosen: Theme | undefined;

export const currentTheme = (): Theme => (chosen ??= loadTheme());

export function chooseTheme(next: Theme): void {
  chosen = next;
  saveTheme(next);
  applyTheme(next);
  listeners.forEach((l) => l());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const nextTheme = (t: Theme): Theme => (t === "auto" ? "light" : t === "light" ? "dark" : "auto");
