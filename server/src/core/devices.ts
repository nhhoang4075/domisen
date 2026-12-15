// Danh sách thiết bị, lấy từ docs/mqtt-topics.md (bảng "Danh sách thiết bị" và mục của từng thiết bị).
// Server dùng nó để kiểm tra lệnh từ web trước khi gửi xuống board, và để web vẽ giao diện.

export type Board = "guard" | "comfort";

export type DeviceKind =
  | "dimmer" // on + level 0..100: đèn trần, đèn ngủ, quạt phòng khách (cùng lệnh với đèn)
  | "switch" // chỉ on: còi, quạt hút bếp
  | "position" // vị trí có tên: cửa, rèm, giàn phơi
  | "color-light" // on, color #RRGGBB, level: đèn WS2812
  | "display" // text: OLED
  | "climate" // temp, humidity (chỉ đọc)
  | "binary" // một trường bool (chỉ đọc): PIR, mưa, nút chạm, cửa sổ
  | "gas" // ppm_raw, alarm (chỉ đọc)
  | "light-sensor" // light_raw, dark (chỉ đọc)
  | "card-reader"; // uid, sự kiện không retain (chỉ đọc)

export interface DeviceInfo {
  /** `<phòng>/<thiết-bị>`, ví dụ `living/ceiling-light`. */
  id: string;
  /** Số thiết bị trong kế hoạch và bản vẽ mặt bằng. */
  number: number;
  label: string;
  board: Board;
  kind: DeviceKind;
  /** Chỉ có ở `binary`: tên trường bool trong state. */
  field?: string;
  /** Chỉ có ở `position`: các vị trí theo đúng thứ tự trong tài liệu (vị trí đầu là vị trí lúc khởi động). */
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
  { id: "living/motion", number: 6, label: "Cảm biến chuyển động", board: "comfort", kind: "binary", field: "motion" },
  { id: "entrance/door", number: 7, label: "Cửa chính", board: "guard", kind: "position", positions: ["closed", "open"] },
  { id: "entrance/display", number: 8, label: "Màn hình ở cửa", board: "guard", kind: "display" },
  { id: "kitchen/exhaust-fan", number: 9, label: "Quạt hút bếp", board: "guard", kind: "switch" },
  { id: "house/alarm", number: 10, label: "Còi báo động", board: "guard", kind: "switch" },
  { id: "entrance/card-reader", number: 11, label: "Đầu đọc thẻ", board: "guard", kind: "card-reader" },
  { id: "bedroom/window", number: 12, label: "Cửa sổ phòng ngủ", board: "guard", kind: "binary", field: "open" },
  { id: "kitchen/gas", number: 13, label: "Cảm biến gas", board: "guard", kind: "gas" },
  { id: "living/curtain", number: 14, label: "Rèm cửa", board: "comfort", kind: "position", positions: ["open", "closed"] },
  { id: "living/mood-light", number: 15, label: "Đèn màu", board: "comfort", kind: "color-light" },
  { id: "balcony/rain", number: 16, label: "Cảm biến mưa", board: "comfort", kind: "binary", field: "raining" },
  { id: "balcony/clothesline", number: 17, label: "Giàn phơi", board: "comfort", kind: "position", positions: ["in", "out"] },
  { id: "living/wall-button", number: 19, label: "Nút cảm ứng", board: "comfort", kind: "binary", field: "pressed" },
];

const BY_ID = new Map(DEVICES.map((d) => [d.id, d]));

export function findDevice(id: string): DeviceInfo | undefined {
  return BY_ID.get(id);
}

export const BOARDS: readonly Board[] = ["guard", "comfort"];

/** Thiết bị chỉ gửi số đo hoặc sự kiện, không nhận lệnh. */
export function isReadOnly(kind: DeviceKind): boolean {
  return kind === "climate" || kind === "binary" || kind === "gas" || kind === "light-sensor" || kind === "card-reader";
}
