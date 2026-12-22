import { useSyncExternalStore } from "react";

export type MotionChoice = "auto" | "reduced";

const KEY = "domisen-motion";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function loadMotion(storage?: Store): MotionChoice {
  try {
    return (storage ?? localStorage).getItem(KEY) === "reduced" ? "reduced" : "auto";
  } catch {
    return "auto";
  }
}

export function saveMotion(motion: MotionChoice, storage?: Store): void {
  try {
    if (motion === "auto") (storage ?? localStorage).removeItem(KEY);
    else (storage ?? localStorage).setItem(KEY, motion);
  } catch {
  }
}

export function applyMotion(motion: MotionChoice, root: { dataset: Record<string, string | undefined> } = document.documentElement): void {
  if (motion === "auto") delete root.dataset.motion;
  else root.dataset.motion = motion;
}

const listeners = new Set<() => void>();
let chosen: MotionChoice | undefined;

export const currentMotion = (): MotionChoice => (chosen ??= loadMotion());

export function chooseMotion(next: MotionChoice): void {
  chosen = next;
  saveMotion(next);
  applyMotion(next);
  listeners.forEach((l) => l());
}

const subscribeMotion = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useMotion = (): MotionChoice => useSyncExternalStore(subscribeMotion, currentMotion, () => "auto");
