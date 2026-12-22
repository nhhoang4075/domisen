// Theo dõi kết quả sau khi người dùng bấm Lưu: board có nối được WiFi và broker mới không. Thuần, không đọc đồng hồ.
#pragma once
#include <cstdint>
#include <string>

namespace domisen::setup {

// Từ lúc lưu, chờ chừng này cho WiFi và broker cùng nối được, quá thì báo lỗi.
inline constexpr uint32_t kApplyTimeoutMs = 20000;
// Nối được rồi thì giữ WiFi cấu hình thêm chừng này để trang kịp hiện "Đã nối", sau đó mới đóng.
inline constexpr uint32_t kCloseAfterConnectedMs = 5000;

enum class ApplyState { Idle, Connecting, Connected, WifiFailed, BrokerFailed };

// Mã ngắn trang hỏi được qua /status: "idle", "connecting", "ok", "wifi", "broker".
const char* applyStateCode(ApplyState state);
// Câu báo lỗi cho mã "wifi" hoặc "broker" (lấy từ địa chỉ /?r=...). Mã khác thì trả rỗng, không bao giờ lặp lại chữ người ngoài gửi.
std::string applyFailureText(const std::string& code);

class ApplyTracker {
 public:
  void start(uint32_t nowMs);
  // Gọi mỗi vòng loop. Đã ra kết quả thì giữ nguyên cho tới lần start sau.
  ApplyState update(uint32_t nowMs, bool wifiUp, bool brokerUp);
  ApplyState state() const { return state_; }
  // Đã nối được và đã chờ đủ để trang hiện kết quả: nên đóng WiFi cấu hình.
  bool closeDue(uint32_t nowMs) const;
  // Xong việc theo dõi (đã đóng WiFi cấu hình): về Idle để closeDue không báo lại mỗi vòng.
  void reset() { state_ = ApplyState::Idle; }

 private:
  ApplyState state_ = ApplyState::Idle;
  uint32_t startedAt_ = 0;
  uint32_t finishedAt_ = 0;
};

}  // namespace domisen::setup
