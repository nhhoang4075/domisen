import { hhmm } from "./components/Happening.tsx";

export function seenLabel(iso: string, online: boolean, now = new Date()): string {
  if (online) return "Đang sử dụng";
  const seen = new Date(iso);
  if (seen.toDateString() === now.toDateString()) return `Lần cuối ${hhmm(iso)}`;
  return `Lần cuối ${seen.getDate()}/${seen.getMonth() + 1}`;
}
