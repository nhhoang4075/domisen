import { forgetAll } from "./cache.ts";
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
  }
}

type Listener = () => void;
const lostListeners = new Set<Listener>();

export function onAccessLost(fn: Listener): () => void {
  lostListeners.add(fn);
  return () => lostListeners.delete(fn);
}

export function lock(): void {
  setToken("");
  forgetAll();
  for (const fn of [...lostListeners]) fn();
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

export function wsQuery(): string {
  const token = getToken();
  return token ? `?token=${encodeURIComponent(token)}` : "";
}
