import type { HouseEvent } from "./shared.ts";

const HEADER = ["Thời gian", "Mức", "Loại", "Thiết bị", "Nội dung", "IP"];
const SEVERITY: Record<string, string> = { info: "thông tin", warning: "chú ý", alarm: "nguy hiểm" };

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function localStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const actorIp = (e: HouseEvent): string => (e.data as { actor?: { ip?: string } } | null)?.actor?.ip ?? "";

export function eventsToCsv(events: HouseEvent[]): string {
  const rows = events.map((e) => [localStamp(e.at), SEVERITY[e.severity] ?? e.severity, e.kind, e.deviceId ?? "", e.message, actorIp(e)]);
  return "\uFEFF" + [HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const csvFileName = (now = new Date()) => `nhat-ky-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;

export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
