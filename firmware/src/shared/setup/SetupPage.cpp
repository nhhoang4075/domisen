#include <shared/setup/SetupPage.h>

#include <domisen_web.h>  // sinh từ src/shared/setup/web/ bởi tools/embed_web.py

#include <algorithm>
#include <map>

namespace domisen::setup {

std::string htmlEscape(const std::string& text) {
  std::string out;
  out.reserve(text.size());
  for (char c : text) {
    switch (c) {
      case '&': out += "&amp;"; break;
      case '<': out += "&lt;"; break;
      case '>': out += "&gt;"; break;
      case '"': out += "&quot;"; break;
      case '\'': out += "&#39;"; break;
      default: out += c;
    }
  }
  return out;
}

// Điền chỗ trống {{tên}} trong mẫu HTML. Quét một lượt từ đầu đến cuối và không quét lại phần vừa điền,
// nên tên WiFi kiểu "{{host}}" do người lạ đặt chỉ hiện nguyên chữ, không bị thay nữa. Chỗ trống không có giá trị thì bỏ trống.
// Giá trị truyền vào phải là HTML an toàn: dữ liệu từ ngoài đã qua htmlEscape.
static std::string fill(const char* tmpl, const std::map<std::string, std::string>& values) {
  const std::string t = tmpl;
  std::string out;
  out.reserve(t.size() + 1024);
  size_t pos = 0;
  while (pos < t.size()) {
    const size_t open = t.find("{{", pos);
    const size_t close = open == std::string::npos ? open : t.find("}}", open + 2);
    if (close == std::string::npos) {
      out.append(t, pos, std::string::npos);
      break;
    }
    out.append(t, pos, open - pos);
    const auto it = values.find(t.substr(open + 2, close - open - 2));
    if (it != values.end()) out += it->second;
    pos = close + 2;
  }
  return out;
}

// Biểu tượng sóng bốn vạch, vạch nào chưa tới mức thì mờ đi. Mạng có mật khẩu thêm ổ khóa nhỏ, mạng mở thì không có.
static std::string signalIcon(int rssi) {
  const int level = rssi >= -55 ? 4 : rssi >= -67 ? 3 : rssi >= -80 ? 2 : 1;
  std::string svg = "<svg class=\"sig\" viewBox=\"0 0 18 14\" width=\"18\" height=\"14\" aria-hidden=\"true\">";
  for (int i = 0; i < 4; ++i) {
    const int h = 4 + i * 3;
    svg += "<rect" + std::string(i < level ? "" : " class=\"off\"") + " x=\"" + std::to_string(i * 5) + "\" y=\"" +
           std::to_string(14 - h) + "\" width=\"3\" height=\"" + std::to_string(h) + "\" rx=\"1\"/>";
  }
  return svg + "</svg>";
}

static const char* kLock =
    "<svg class=\"lock\" viewBox=\"0 0 12 14\" width=\"11\" height=\"13\" aria-hidden=\"true\">"
    "<rect x=\"1\" y=\"6\" width=\"10\" height=\"8\" rx=\"2\" fill=\"currentColor\"/>"
    "<path d=\"M3.5 6V4.5a2.5 2.5 0 0 1 5 0V6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"/></svg>";

// Danh sách cao khoảng 4 hàng rưỡi rồi cuộn bên trong (hàng thứ năm bị cắt nửa chừng để gợi ý còn nữa), nên nhiều mạng
// vẫn không đẩy các ô nhập và nút Lưu ra khỏi một màn hình điện thoại.
static const size_t kMaxListed = 20;

std::string renderSetupPage(const SetupPageData& d) {
  // Mạng mạnh nhất lên đầu, bỏ mạng ẩn (không có tên) và trùng tên (nhiều bộ phát cùng một WiFi), lấy tối đa kMaxListed.
  std::vector<ScannedNetwork> nets = d.networks;
  std::sort(nets.begin(), nets.end(), [](const ScannedNetwork& a, const ScannedNetwork& b) { return a.rssi > b.rssi; });
  std::vector<ScannedNetwork> unique;
  for (const ScannedNetwork& n : nets) {
    if (n.ssid.empty() || unique.size() >= kMaxListed) continue;
    const bool seen = std::any_of(unique.begin(), unique.end(), [&](const ScannedNetwork& u) { return u.ssid == n.ssid; });
    if (!seen) unique.push_back(n);
  }

  std::string networks;
  if (d.scanning) {
    // Sáu hàng khung, cắt ở đúng chiều cao tối đa của danh sách: quét xong trang không giật dài ra.
    networks = "<div class=\"nets\" aria-busy=\"true\">";
    for (int i = 0; i < 6; ++i) networks += "<div class=\"sk\"></div>";
    networks += "</div>";
  } else if (unique.empty()) {
    networks = "<p class=\"hint\">Không thấy mạng nào, nhập tên tay.</p>";
  } else {
    networks = "<div class=\"nets\">";
    for (const ScannedNetwork& n : unique) {
      const bool on = n.ssid == d.form.wifiSsid;
      networks += std::string("<button type=\"button\" class=\"net") + (on ? " on" : "") + "\" data-ssid=\"" + htmlEscape(n.ssid) +
                  "\">" + htmlEscape(n.ssid) + "<small>" + (n.secure ? kLock : "") + signalIcon(n.rssi) + "</small></button>";
    }
    networks += "</div>";
  }

  return fill(kSetupHtml,
              {
                  // Đang quét thì tự tải lại để danh sách hiện ra, khỏi phải bấm.
                  {"refresh", d.scanning ? "<meta http-equiv=\"refresh\" content=\"3\">" : ""},
                  {"node", htmlEscape(d.nodeName)},
                  {"error", d.error.empty() ? "" : "<div class=\"err\" role=\"alert\">" + htmlEscape(d.error) + "</div>"},
                  {"scan", d.scanning ? "<span><i class=\"spin\"></i>Đang quét</span>" : "<a href=\"/scan\">Quét lại</a>"},
                  {"networks", networks},
                  {"ssid", htmlEscape(d.form.wifiSsid)},
                  {"wifi_pass", htmlEscape(d.form.wifiPass)},
                  {"host", htmlEscape(d.form.host)},
                  {"port", std::to_string(d.form.port == 0 ? 1883 : d.form.port)},
                  {"user", htmlEscape(d.form.user)},
                  {"mqtt_pass", htmlEscape(d.form.pass)},
              });
}

std::string renderApplyPage(const std::string& nodeName) {
  return fill(kApplyHtml, {{"node", htmlEscape(nodeName)}});
}

}  // namespace domisen::setup
