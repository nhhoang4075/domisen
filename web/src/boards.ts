export const BOARD_LABELS: Record<string, string> = { guard: "An ninh", comfort: "Tiện nghi" };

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

export function formatAgo(iso: string | null, now: number): string {
  if (!iso) return "chưa thấy";
  const s = Math.floor((now - Date.parse(iso)) / 1000);
  if (s < 5) return "vừa xong";
  return `${formatDuration(s)} trước`;
}
