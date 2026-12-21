// Xuất nhật ký ra CSV. Thuần, có test. Có dấu BOM đầu file để Excel đọc đúng tiếng Việt.

import type { HouseEvent } from "./shared.ts";

const HEADER = ["Thời gian", "Mức", "Loại", "Thiết bị", "Nội dung"];
const SEVERITY: Record<string, string> = { info: "thông tin", warning: "chú ý", alarm: "nguy hiểm" };

/**
 * Ô bắt đầu bằng = + - @ hoặc tab thì Excel, Google Sheets hiểu là công thức. Nhật ký có chữ người dùng đặt (tên thẻ, tên luật,
 * nội dung báo tin) nên thêm dấu ' phía trước để nó chỉ là chữ (khuyến nghị của OWASP về CSV injection).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Bọc trong ngoặc kép nếu có dấu phẩy, ngoặc kép hay xuống dòng; ngoặc kép trong ô viết đôi. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-22 19:05:03" theo giờ máy. */
export function localStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function eventsToCsv(events: HouseEvent[]): string {
  const rows = events.map((e) => [localStamp(e.at), SEVERITY[e.severity] ?? e.severity, e.kind, e.deviceId ?? "", e.message]);
  return "\uFEFF" + [HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const csvFileName = (now = new Date()) => `nhat-ky-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;

/** Tải file về máy bằng một thẻ <a download> tạm. */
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
