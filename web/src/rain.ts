// Cảm biến mưa đang báo gì, để hỏi lại trước khi đưa giàn phơi ra lúc trời mưa.
// Giữ ngoài React vì lệnh gửi từ nhiều nơi (ô thiết bị, mặt bằng, giọng nói); useHouse.ts cập nhật khi có tin mới.

import type { ServerMessage } from "./shared.ts";

const RAIN = "balcony/rain";

let raining = false;

export const isRaining = (): boolean => raining;
export const setRaining = (value: boolean): void => {
  raining = value;
};

/** Đọc tin WebSocket: ảnh chụp lúc nối và mỗi lần cảm biến mưa đổi trạng thái. */
export function trackRain(message: ServerMessage): void {
  if (message.type === "snapshot") raining = message.devices[RAIN]?.state.raining === true;
  else if (message.type === "device" && message.deviceId === RAIN) raining = message.state.raining === true;
}
