// Luật thuần: khi nào board mở WiFi cấu hình (captive portal) và khi nào đóng. Không biết phần cứng, không đọc đồng hồ.
#pragma once
#include <cstdint>

namespace domisen::setup {

// Mất WiFi liên tục từng này thì mở. Đủ lâu để router khởi động lại hay board khởi động trước router vẫn tự nối được.
inline constexpr uint32_t kOfflineBeforePortalMs = 60000;
// Giữ nút liên tục từng này thì mở thủ công (nút BOOT của board).
inline constexpr uint32_t kButtonHoldMs = 3000;
// Mở tự động mà WiFi đã nối lại được từng này thì đóng.
inline constexpr uint32_t kCloseAfterWifiUpMs = 30000;
// Mở quá lâu mà không ai lưu thì đóng, để WiFi cấu hình không phát mãi.
inline constexpr uint32_t kPortalMaxOpenMs = 600000;

class SetupPortalPolicy {
 public:
  struct Input {
    uint32_t nowMs;
    bool wifiUp;      // WiFi đang nối router
    bool hasConfig;   // đã biết cả WiFi lẫn broker
    bool buttonDown;  // nút đang được giữ
  };

  // Gọi mỗi vòng loop. Trả true nếu WiFi cấu hình nên đang mở.
  bool update(const Input& in);
  // Người dùng vừa lưu cấu hình mới: giữ mở để trang báo được kết quả nối, tính lại giờ hết hạn từ bây giờ.
  void markSaved(uint32_t nowMs);
  // Đóng ngay (nối được rồi), tính lại thời gian mất WiFi từ bây giờ.
  void close(uint32_t nowMs);
  bool open() const { return open_; }

 private:
  bool started_ = false;
  bool wasUp_ = false;
  uint32_t offlineSince_ = 0;
  uint32_t upSince_ = 0;
  bool open_ = false;
  bool manual_ = false;  // mở bằng nút: không tự đóng khi WiFi nối lại, chỉ đóng khi lưu hoặc hết giờ
  uint32_t openedAt_ = 0;
  bool buttonDown_ = false;
  uint32_t buttonSince_ = 0;
};

}  // namespace domisen::setup
