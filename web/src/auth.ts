import { forgetAll } from "./cache.ts";
const KEY = "domisen-token";
const DEVICE = "domisen-device";

export function deviceKey(): string {
  try {
    const saved = localStorage.getItem(DEVICE);
    if (saved) return saved;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE, key);
    return key;
  } catch {
    return "";
  }
}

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
