// Câu chữ mô tả trạng thái và gợi ý thao tác của thiết bị, dùng cho mặt bằng, thẻ gợi ý và bảng phòng.

import { positionLabel, type DeviceInfo } from "./shared.ts";

/** Nhãn hai trạng thái của cảm biến bool: [đúng, sai]. */
export const BINARY_LABELS: Record<string, [string, string]> = {
  open: ["Đang mở", "Đang đóng"],
  raining: ["Đang mưa", "Không mưa"],
  pressed: ["Đang chạm", "Không chạm"],
};

export function binaryLabel(field: string | undefined, value: unknown): string {
  const labels = BINARY_LABELS[field ?? ""];
  if (!labels || typeof value !== "boolean") return "Không rõ";
  return value ? labels[0] : labels[1];
}

/** Trạng thái hiện tại bằng một cụm chữ ngắn. */
export function stateText(device: DeviceInfo, state: Record<string, unknown> | undefined): string {
  if (!state) return "chưa có dữ liệu";
  switch (device.kind) {
    case "dimmer":
      return state.on === true ? `bật ${state.level ?? ""}%` : "tắt";
    case "switch":
      return state.on === true ? "bật" : "tắt";
    case "position":
      return positionLabel(String(state.position));
    case "climate":
      return `${state.temp ?? "?"}°C, ${state.humidity ?? "?"}%`;
    case "gas":
      return state.alarm === true ? "CÓ GAS" : "bình thường";
    case "light-sensor":
      return state.dark === true ? "trời tối" : "trời sáng";
    case "binary": {
      const label = binaryLabel(device.field, state[device.field ?? ""]);
      return device.field === "raining" && typeof state.rain_raw === "number" ? `${label} (${state.rain_raw})` : label;
    }
    case "display":
      return String(state.text ?? "").replace(/\n/g, " / ");
    case "card-reader":
      return typeof state.uid === "string" ? `thẻ ${state.uid}` : "chưa quẹt";
  }
}

/** Dòng gợi ý dưới thẻ gợi ý: bấm vào thiết bị sẽ làm gì. */
export function tapHint(device: DeviceInfo, state: Record<string, unknown> | undefined): string {
  if (device.kind === "dimmer" || device.kind === "switch") return state?.on === true ? "Bấm để tắt" : "Bấm để bật";
  if (device.id === "entrance/door") return state?.position === "open" ? "Bấm để đóng" : "Bấm để mở, có hỏi xác nhận";
  if (device.id === "balcony/clothesline") return state?.position === "out" ? "Bấm để thu vào" : "Bấm để đưa ra";
  return "Chỉ xem";
}
