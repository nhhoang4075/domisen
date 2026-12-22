// Trang cấu hình WiFi và broker do board tự phục vụ. Thuần: nhận dữ liệu, trả HTML, không biết máy chủ web hay phần cứng.
#pragma once
#include <shared/setup/NetConfig.h>

#include <string>
#include <vector>

namespace domisen::setup {

struct ScannedNetwork {
  std::string ssid;
  int rssi = 0;  // dBm, càng gần 0 càng mạnh
  bool secure = true;
};

struct SetupPageData {
  std::string nodeName;  // "guard" hoặc "comfort"
  NetConfig form;        // giá trị điền sẵn trong các ô
  std::vector<ScannedNetwork> networks;
  bool scanning = false;
  std::string error;     // rỗng nếu không có lỗi
};

// Thay & < > " ' bằng thực thể HTML. Tên WiFi do người lạ đặt nên không bao giờ chèn thẳng vào trang.
std::string htmlEscape(const std::string& text);

std::string renderSetupPage(const SetupPageData& data);
// Trang sau khi bấm Lưu: "Đang nối...", tự hỏi /status rồi báo kết quả hoặc quay về form kèm lý do.
std::string renderApplyPage(const std::string& nodeName);

}  // namespace domisen::setup
