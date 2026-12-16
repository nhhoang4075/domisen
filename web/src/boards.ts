// Chữ hiển thị cho tình trạng board. Thuần, có test.

export const BOARD_LABELS: Record<string, string> = { guard: "An ninh", comfort: "Tiện nghi" };

/** Thời gian chạy từ số giây: "45 giây", "12 phút", "3 giờ 5 phút", "2 ngày 4 giờ". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 === 0 ? `${h} giờ` : `${h} giờ ${m % 60} phút`;
  const d = Math.floor(h / 24);
  return h % 24 === 0 ? `${d} ngày` : `${d} ngày ${h % 24} giờ`;
}

/** "vừa xong", "12 giây trước", "3 phút trước"... Chưa thấy lần nào thì "chưa thấy". */
export function formatAgo(iso: string | null, now: number): string {
  if (!iso) return "chưa thấy";
  const s = Math.floor((now - Date.parse(iso)) / 1000);
  if (s < 5) return "vừa xong";
  return `${formatDuration(s)} trước`;
}
