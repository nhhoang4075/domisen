export type Board = "guard" | "comfort";

export type DeviceKind =
  | "dimmer"
  | "switch"
  | "position"
  | "display"
  | "climate"
  | "binary"
  | "gas"
  | "light-sensor"
  | "card-reader";

export interface DeviceInfo {
  id: string;
  number: number;
  label: string;
  board: Board;
  kind: DeviceKind;
  field?: string;
  positions?: string[];
}

export const ROOMS: Record<string, string> = {
  living: "Phòng khách",
  bedroom: "Phòng ngủ",
  kitchen: "Bếp",
  entrance: "Lối vào",
  balcony: "Ban công",
  house: "Cả nhà",
};

export const DEVICES: readonly DeviceInfo[] = [
  { id: "living/ceiling-light", number: 1, label: "Đèn trần", board: "comfort", kind: "dimmer" },
  { id: "bedroom/night-light", number: 2, label: "Đèn ngủ", board: "comfort", kind: "dimmer" },
  { id: "living/fan", number: 3, label: "Quạt phòng khách", board: "comfort", kind: "dimmer" },
  { id: "living/climate", number: 4, label: "Nhiệt độ, độ ẩm", board: "comfort", kind: "climate" },
  { id: "living/light-sensor", number: 5, label: "Cảm biến ánh sáng", board: "comfort", kind: "light-sensor" },
  { id: "entrance/door", number: 7, label: "Cửa chính", board: "guard", kind: "position", positions: ["closed", "open"] },
  { id: "entrance/display", number: 8, label: "Màn hình ở cửa", board: "guard", kind: "display" },
  { id: "kitchen/exhaust-fan", number: 9, label: "Quạt hút bếp", board: "guard", kind: "switch" },
  { id: "house/alarm", number: 10, label: "Còi báo động", board: "guard", kind: "switch" },
  { id: "entrance/card-reader", number: 11, label: "Đầu đọc thẻ", board: "guard", kind: "card-reader" },
  { id: "bedroom/window", number: 12, label: "Cửa sổ phòng ngủ", board: "guard", kind: "binary", field: "open" },
  { id: "kitchen/gas", number: 13, label: "Cảm biến gas", board: "guard", kind: "gas" },
  { id: "balcony/rain", number: 16, label: "Cảm biến mưa", board: "comfort", kind: "binary", field: "raining" },
  { id: "balcony/clothesline", number: 17, label: "Giàn phơi", board: "comfort", kind: "position", positions: ["in", "out"] },
  { id: "living/wall-button", number: 19, label: "Nút cảm ứng", board: "comfort", kind: "binary", field: "pressed" },
];

const BY_ID = new Map(DEVICES.map((d) => [d.id, d]));

export function findDevice(id: string): DeviceInfo | undefined {
  return BY_ID.get(id);
}

export const BOARDS: readonly Board[] = ["guard", "comfort"];

export function isReadOnly(kind: DeviceKind): boolean {
  return kind === "climate" || kind === "binary" || kind === "gas" || kind === "light-sensor" || kind === "card-reader";
}
