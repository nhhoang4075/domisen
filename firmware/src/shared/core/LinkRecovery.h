// Luật thuần: khi nào nên bắt đầu nối lại đường truyền vì mất kết nối broker quá lâu. Không biết phần cứng, không đọc đồng hồ.
#pragma once

namespace domisen::core {

// lastOkMs: lần cuối đường truyền và broker cùng nối được (hoặc lúc board bật). lastRecoverMs: lần cuối đã thử hồi phục.
// Hồi phục khi đã mất kết nối từ afterMs trở lên, và cũng đã qua afterMs kể từ lần hồi phục trước, để không hồi phục dồn dập.
// Phép trừ không dấu nên vẫn đúng khi millis() quay vòng.
inline bool shouldRecoverLink(unsigned long nowMs, unsigned long lastOkMs, unsigned long lastRecoverMs,
                              unsigned long afterMs) {
  return nowMs - lastOkMs >= afterMs && nowMs - lastRecoverMs >= afterMs;
}

}  // namespace domisen::core
