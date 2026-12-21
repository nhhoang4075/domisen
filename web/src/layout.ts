// Bố cục nhà: phòng nào ở đâu trên mặt bằng, thiết bị nào thuộc phòng nào, tên ngắn của thiết bị.
// Tọa độ theo khung nhìn "45 55 470 322" của HouseMap (bản vẽ gốc: docs/plan/ke-hoach.html).

export interface RoomLayout {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Ngoài trời (nét đứt, không có tường). */
  outdoor?: boolean;
  /** Thiết bị của phòng, theo thứ tự hiện ở bảng bên phải. */
  devices: string[];
}

export const ROOM_LAYOUT: RoomLayout[] = [
  { id: "living", name: "Phòng khách", x: 75, y: 75, w: 172, h: 230, devices: ["living/ceiling-light", "living/fan", "living/climate", "living/light-sensor", "living/wall-button"] },
  { id: "bedroom", name: "Phòng ngủ", x: 250, y: 75, w: 135, h: 105, devices: ["bedroom/night-light", "bedroom/window"] },
  { id: "kitchen", name: "Bếp", x: 250, y: 183, w: 135, h: 122, devices: ["kitchen/exhaust-fan", "kitchen/gas", "house/alarm"] },
  { id: "balcony", name: "Ban công", x: 393, y: 75, w: 106, h: 105, outdoor: true, devices: ["balcony/rain", "balcony/clothesline"] },
  { id: "entrance", name: "Lối vào", x: 75, y: 315, w: 172, h: 50, outdoor: true, devices: ["entrance/door", "entrance/display", "entrance/card-reader"] },
];

export const roomOf = (deviceId: string): string | undefined => ROOM_LAYOUT.find((r) => r.devices.includes(deviceId))?.id;

/** Tâm biểu tượng thiết bị trên mặt bằng. */
export const MARKERS: Record<string, [number, number]> = {
  "living/ceiling-light": [160, 140],
  "bedroom/night-light": [340, 130],
  "living/fan": [200, 190],
  "living/climate": [92, 120],
  "living/light-sensor": [92, 215],
  "entrance/door": [150, 295],
  "entrance/display": [132, 340],
  "kitchen/exhaust-fan": [360, 285],
  "house/alarm": [285, 285],
  "entrance/card-reader": [100, 340],
  "bedroom/window": [362, 90],
  "kitchen/gas": [320, 285],
  "balcony/rain": [446, 122],
  "balcony/clothesline": [446, 160],
  "living/wall-button": [225, 285],
};

/** Tên ngắn trong bảng phòng (tên đầy đủ ở server dùng cho nhật ký và luật). */
export const SHORT_NAMES: Record<string, string> = {
  "living/ceiling-light": "Đèn trần",
  "living/fan": "Quạt",
  "living/climate": "Nhiệt độ, độ ẩm",
  "living/light-sensor": "Ánh sáng",
  "living/wall-button": "Nút cảm ứng",
  "bedroom/night-light": "Đèn ngủ",
  "bedroom/window": "Cửa sổ",
  "kitchen/exhaust-fan": "Quạt hút",
  "kitchen/gas": "Cảm biến gas",
  "house/alarm": "Còi báo động",
  "balcony/rain": "Cảm biến mưa",
  "balcony/clothesline": "Giàn phơi",
  "entrance/door": "Cửa chính",
  "entrance/display": "Màn hình cửa",
  "entrance/card-reader": "Đầu đọc thẻ",
};

export const shortName = (id: string, fallback: string): string => SHORT_NAMES[id] ?? fallback;
