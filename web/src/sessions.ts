import { hhmm } from "./components/Happening.tsx";

const ACTIVE_MS = 2 * 60_000;

export function seenLabel(iso: string, now = new Date()): string {
  const seen = new Date(iso);
  if (now.getTime() - seen.getTime() < ACTIVE_MS) return "Đang dùng";
  if (seen.toDateString() === now.toDateString()) return `Dùng lúc ${hhmm(iso)}`;
  return `Dùng ngày ${seen.getDate()}/${seen.getMonth() + 1}`;
}
