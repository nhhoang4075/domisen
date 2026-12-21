// Bốn chế độ nhà: tên, biểu tượng và những việc mỗi chế độ làm (khớp server/src/core/modes.ts, docs/server.md mục "Chế độ").
// `info` hiện ở thẻ gợi ý khi rê chuột, và trong hộp thoại xác nhận của lối tắt.

export const MODE_BUTTONS = [
  { id: "home", label: "Về nhà", info: ["Mở cửa chính, tự đóng sau 10 giây", "Đèn trần bật 80%", "Tắt đèn ngủ", "Màn hình ở cửa hiện “Chào mừng về nhà”"] },
  { id: "sleep", label: "Đi ngủ", info: ["Tắt đèn trần", "Đèn ngủ bật 20%", "Khóa cửa chính", "Tạm dừng tự bật đèn"] },
  { id: "guest", label: "Tiếp khách", info: ["Đèn trần bật 100%", "Quạt bật 60%", "Màn hình ở cửa hiện “Xin chào quý khách”"] },
  { id: "away", label: "Vắng nhà", info: ["Tắt đèn trần, đèn ngủ và quạt", "Khóa cửa chính", "Bật chống trộm sau 10 giây", "Tạm dừng tự bật đèn và quạt"] },
] as const;

export type ModeId = (typeof MODE_BUTTONS)[number]["id"];

export const isModeId = (value: unknown): value is ModeId => MODE_BUTTONS.some((m) => m.id === value);

export const modeLabel = (id: string): string => MODE_BUTTONS.find((m) => m.id === id)?.label ?? id;

/** Các việc của chế độ nối thành một câu: "Tắt đèn trần, đèn ngủ bật 20%, khóa cửa chính." */
export function modeSentence(id: ModeId): string {
  const info = MODE_BUTTONS.find((m) => m.id === id)?.info ?? [];
  return info.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(", ") + ".";
}
