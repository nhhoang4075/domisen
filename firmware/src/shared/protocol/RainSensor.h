// Mã hóa trạng thái cảm biến mưa đọc bằng chân AO.
#pragma once
#include <string>

namespace domisen::protocol {

// {"rain_raw":3920,"raining":false}
std::string encodeRainSensorState(bool raining, int rainRaw);
// Chưa đọc lần nào: {"rain_raw":null,"raining":null}
std::string encodeRainSensorUnavailable();

}  // namespace domisen::protocol
