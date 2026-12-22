// Cấu hình mạng qua WiFi cấu hình (captive portal): kiểm tra, đọc form, trang HTML, luật mở và đóng. Không cần phần cứng.
#include <shared/adapters_fake/FakeNetConfigStore.h>
#include <shared/setup/NetConfig.h>
#include <shared/setup/ApplyTracker.h>
#include <shared/setup/SetupPage.h>
#include <shared/setup/SetupPortalPolicy.h>
#include <unity.h>

#include <map>

using namespace domisen::setup;

void setUp() {}
void tearDown() {}

static NetConfig good() { return {"Nha-Hoang", "matkhau123", "192.168.1.5", 1883, "domisen", "bi-mat"}; }

static FormResult form(std::map<std::string, std::string> values) {
  return parseNetForm([&](const std::string& name) { return values.count(name) ? values[name] : std::string(); });
}

// ---------- kiểm tra cấu hình ----------

void test_cau_hinh_hop_le() { TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(good())); }

void test_wifi_khong_mat_khau_va_broker_khong_mat_khau_van_hop_le() {
  NetConfig c = good();
  c.wifiPass = "";
  c.user = "";
  c.pass = "";
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_ten_wifi_rong_hoac_qua_dai() {
  NetConfig c = good();
  c.wifiSsid = "";
  TEST_ASSERT_EQUAL(NetConfigError::SsidEmpty, validateNetConfig(c));
  c.wifiSsid = std::string(33, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::SsidTooLong, validateNetConfig(c));
  c.wifiSsid = std::string(32, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_mat_khau_wifi_phai_tu_8_den_63() {
  NetConfig c = good();
  c.wifiPass = "1234567";
  TEST_ASSERT_EQUAL(NetConfigError::WifiPassLength, validateNetConfig(c));
  c.wifiPass = std::string(64, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::WifiPassLength, validateNetConfig(c));
  c.wifiPass = std::string(63, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_dia_chi_broker() {
  NetConfig c = good();
  for (const char* ok : {"192.168.1.5", "my-device.local", "broker_1.example.com", "a"}) {
    c.host = ok;
    TEST_ASSERT_EQUAL_MESSAGE(NetConfigError::None, validateNetConfig(c), ok);
  }
  c.host = "";
  TEST_ASSERT_EQUAL(NetConfigError::HostEmpty, validateNetConfig(c));
  for (const char* bad : {"co dau cach", "http://x", "x/y", ".local", "x.", "máy"}) {
    c.host = bad;
    TEST_ASSERT_EQUAL_MESSAGE(NetConfigError::HostInvalid, validateNetConfig(c), bad);
  }
  c.host = std::string(64, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::HostInvalid, validateNetConfig(c));
}

void test_tai_khoan_mqtt() {
  NetConfig c = good();
  c.user = "";
  TEST_ASSERT_EQUAL(NetConfigError::PassWithoutUser, validateNetConfig(c));
  c = good();
  c.user = std::string(65, 'u');
  TEST_ASSERT_EQUAL(NetConfigError::UserTooLong, validateNetConfig(c));
  c = good();
  c.pass = std::string(65, 'p');
  TEST_ASSERT_EQUAL(NetConfigError::PassTooLong, validateNetConfig(c));
}

void test_moi_loi_co_cau_bao_tieng_viet_con_none_thi_rong() {
  TEST_ASSERT_EQUAL_STRING("", netConfigErrorText(NetConfigError::None));
  for (NetConfigError e : {NetConfigError::SsidEmpty, NetConfigError::SsidTooLong, NetConfigError::WifiPassLength, NetConfigError::HostEmpty,
                           NetConfigError::HostInvalid, NetConfigError::PortInvalid, NetConfigError::UserTooLong,
                           NetConfigError::PassTooLong, NetConfigError::PassWithoutUser}) {
    TEST_ASSERT_TRUE(std::string(netConfigErrorText(e)).size() > 10);
  }
}

// ---------- tên .local ----------

void test_ten_mdns() {
  TEST_ASSERT_TRUE(isMdnsName("my-device.local"));
  TEST_ASSERT_TRUE(isMdnsName("My-Device.LOCAL"));
  TEST_ASSERT_FALSE(isMdnsName("192.168.1.5"));
  TEST_ASSERT_FALSE(isMdnsName("broker.example.com"));
  TEST_ASSERT_FALSE(isMdnsName(".local"));
  TEST_ASSERT_EQUAL_STRING("my-device", mdnsLabel("my-device.local").c_str());
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", mdnsLabel("192.168.1.5").c_str());
}

// ---------- đọc form ----------

void test_form_hop_le_cat_khoang_trang_dau_cuoi_nhung_giu_mat_khau() {
  FormResult r = form({{"ssid", "  Nha-Hoang "}, {"wifi_pass", " pass 1234 "}, {"host", " 192.168.1.5 "}, {"port", " 1884 "}, {"user", " u "}, {"mqtt_pass", " p "}});
  TEST_ASSERT_EQUAL(NetConfigError::None, r.error);
  TEST_ASSERT_EQUAL_STRING("Nha-Hoang", r.config.wifiSsid.c_str());
  TEST_ASSERT_EQUAL_STRING(" pass 1234 ", r.config.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", r.config.host.c_str());
  TEST_ASSERT_EQUAL(1884, r.config.port);
  TEST_ASSERT_EQUAL_STRING("u", r.config.user.c_str());
  TEST_ASSERT_EQUAL_STRING(" p ", r.config.pass.c_str());
}

void test_form_cong_khong_hop_le() {
  for (const char* bad : {"", "0", "65536", "abc", "18 83", "-1", "123456", "1883.5"}) {
    FormResult r = form({{"ssid", "x"}, {"host", "h"}, {"port", bad}});
    TEST_ASSERT_EQUAL_MESSAGE(NetConfigError::PortInvalid, r.error, bad);
  }
  TEST_ASSERT_EQUAL(NetConfigError::None, form({{"ssid", "x"}, {"host", "h"}, {"port", "65535"}}).error);
}

void test_form_bao_loi_dung_thu_tu_wifi_roi_broker_roi_cong() {
  TEST_ASSERT_EQUAL(NetConfigError::SsidEmpty, form({{"host", "h"}, {"port", "abc"}}).error);
  TEST_ASSERT_EQUAL(NetConfigError::HostEmpty, form({{"ssid", "x"}, {"port", "abc"}}).error);
  TEST_ASSERT_EQUAL(NetConfigError::PortInvalid, form({{"ssid", "x"}, {"host", "h"}, {"port", "abc"}}).error);
}

// ---------- cấu hình đang dùng ----------

void test_dung_cau_hinh_da_luu_neu_hop_le_khong_thi_mac_dinh() {
  NetConfig defaults = {"Mac-dinh", "", "10.0.0.1", 1883, "", ""};
  TEST_ASSERT_EQUAL_STRING("Nha-Hoang", effectiveNetConfig(good(), defaults).wifiSsid.c_str());
  TEST_ASSERT_EQUAL_STRING("Mac-dinh", effectiveNetConfig(std::nullopt, defaults).wifiSsid.c_str());
  NetConfig broken = good();
  broken.host = "";
  TEST_ASSERT_EQUAL_STRING("Mac-dinh", effectiveNetConfig(broken, defaults).wifiSsid.c_str());
}

void test_mat_khau_de_trong_giu_mat_khau_cu_khi_ten_khong_doi() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.wifiPass = "";
  in.pass = "";
  NetConfig out = mergeKeptSecrets(in, cur);
  TEST_ASSERT_EQUAL_STRING("matkhau123", out.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("bi-mat", out.pass.c_str());
}

void test_mat_khau_de_trong_la_khong_co_mat_khau_khi_doi_ten() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.wifiSsid = "Wifi-khac";
  in.wifiPass = "";
  in.user = "nguoi-khac";
  in.pass = "";
  NetConfig out = mergeKeptSecrets(in, cur);
  TEST_ASSERT_EQUAL_STRING("", out.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("", out.pass.c_str());
}

void test_mat_khau_moi_nhap_thi_dung_mat_khau_moi() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.wifiPass = "moi-12345";
  in.pass = "moi";
  NetConfig out = mergeKeptSecrets(in, cur);
  TEST_ASSERT_EQUAL_STRING("moi-12345", out.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("moi", out.pass.c_str());
}

void test_doi_dia_chi_hoac_cong_broker_thi_khong_giu_mat_khau_mqtt() {
  NetConfig cur = good();
  NetConfig toHost = cur;  // kẻ trỏ broker sang máy của họ, để trống ô mật khẩu
  toHost.pass = "";
  toHost.host = "192.168.9.9";
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(toHost, cur).pass.c_str());
  NetConfig toPort = cur;
  toPort.pass = "";
  toPort.port = 8883;
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(toPort, cur).pass.c_str());
  // Mật khẩu WiFi giữ theo tên WiFi như cũ, không phụ thuộc broker.
  NetConfig onlyBroker = cur;
  onlyBroker.wifiPass = "";
  onlyBroker.host = "192.168.9.9";
  TEST_ASSERT_EQUAL_STRING("matkhau123", mergeKeptSecrets(onlyBroker, cur).wifiPass.c_str());
}

void test_doi_broker_ma_de_trong_mat_khau_thi_bao_nhap_lai() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.pass = "";
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));      // broker không đổi: giữ, không báo
  in.host = "192.168.9.9";
  TEST_ASSERT_EQUAL(NetConfigError::MqttPassNeedsRetype, checkKeptSecrets(in, cur));
  in.pass = "nhap-lai";
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));      // đã nhập lại
  in.pass = "";
  in.user = "";                                                              // bỏ luôn đăng nhập thì không có gì để giữ
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));
  TEST_ASSERT_TRUE(std::string(netConfigErrorText(NetConfigError::MqttPassNeedsRetype)).find("nhập lại mật khẩu MQTT") != std::string::npos);
}

void test_khong_giu_mat_khau_mqtt_khi_khong_co_ten_dang_nhap() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.user = "";
  in.pass = "";
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(in, cur).pass.c_str());
}

void test_kho_luu_gia() {
  domisen::adapters::fake::FakeNetConfigStore store;
  TEST_ASSERT_FALSE(store.load().has_value());
  TEST_ASSERT_TRUE(store.save(good()));
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", store.load()->host.c_str());
  store.clear();
  TEST_ASSERT_FALSE(store.load().has_value());
}

// ---------- trang HTML ----------

static bool has(const std::string& text, const std::string& part) { return text.find(part) != std::string::npos; }

void test_trang_dien_san_gia_tri_va_goi_y_wifi_manh_nhat_truoc() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form = good();
  d.networks = {{"Yeu", -80, true}, {"Manh", -40, true}, {"Manh", -70, true}, {"", -30, true}, {"Mo", -60, false}};
  std::string html = renderSetupPage(d);
  TEST_ASSERT_TRUE(has(html, "value=\"Nha-Hoang\""));
  TEST_ASSERT_TRUE(has(html, "value=\"192.168.1.5\""));
  TEST_ASSERT_TRUE(has(html, "value=\"1883\""));
  TEST_ASSERT_TRUE(has(html, "action=\"/save\""));
  const size_t manh = html.find("data-ssid=\"Manh\"");
  const size_t mo = html.find("data-ssid=\"Mo\"");
  const size_t yeu = html.find("data-ssid=\"Yeu\"");
  TEST_ASSERT_TRUE(manh != std::string::npos && manh < mo && mo < yeu);  // mạnh nhất lên đầu
  TEST_ASSERT_EQUAL(manh, html.rfind("data-ssid=\"Manh\""));           // không trùng
  size_t locks = 0;  // ổ khóa chỉ có ở mạng có mật khẩu (Manh, Yeu), mạng mở (Mo) thì không
  for (size_t pos = html.find("class=\"lock\""); pos != std::string::npos; pos = html.find("class=\"lock\"", pos + 1)) ++locks;
  TEST_ASSERT_EQUAL(2, locks);
  TEST_ASSERT_FALSE(has(html, "data-ssid=\"\""));                       // mạng ẩn không hiện
}

void test_trang_co_tieu_de_va_logo() {
  for (const std::string& html : {renderSetupPage({}), renderApplyPage("guard")}) {
    TEST_ASSERT_TRUE(has(html, "<title>Domisen | Cấu hình</title>"));
    TEST_ASSERT_TRUE(has(html, "<h1><svg"));        // logo ngay trong tiêu đề
    TEST_ASSERT_TRUE(has(html, "rel=\"icon\""));  // biểu tượng trên thẻ trình duyệt
  }
}

void test_trang_chi_hien_toi_da_hai_muoi_mang() {
  SetupPageData d;
  for (int i = 0; i < 30; ++i) d.networks.push_back({"Mang" + std::to_string(100 + i), -40 - i, true});
  std::string html = renderSetupPage(d);
  size_t count = 0;
  for (size_t pos = html.find("data-ssid="); pos != std::string::npos; pos = html.find("data-ssid=", pos + 1)) ++count;
  TEST_ASSERT_EQUAL(20, count);
}

void test_trang_tu_tai_lai_khi_dang_quet() {
  SetupPageData d;
  d.scanning = true;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "http-equiv=\"refresh\""));
  d.scanning = false;
  TEST_ASSERT_FALSE(has(renderSetupPage(d), "http-equiv=\"refresh\""));
}

void test_trang_khong_chen_thang_chu_nguy_hiem() {
  SetupPageData d;
  d.nodeName = "<b>x</b>";
  d.form = good();
  d.form.wifiSsid = "\"><script>alert(1)</script>";
  d.form.pass = "p\"q";
  d.networks = {{"</button><script>x</script>", -50, true}};
  d.error = "<i>lỗi</i>";
  std::string html = renderSetupPage(d);
  TEST_ASSERT_FALSE(has(html, "<script>alert"));  // trang có một <script> của chính nó, nhưng không có chữ lạ nào chèn vào
  TEST_ASSERT_FALSE(has(html, "<script>x"));
  TEST_ASSERT_FALSE(has(html, "<b>x</b>"));
  TEST_ASSERT_FALSE(has(html, "<i>lỗi</i>"));
  TEST_ASSERT_TRUE(has(html, "&lt;script&gt;"));
  TEST_ASSERT_TRUE(has(html, "p&quot;q"));
}

void test_trang_bao_loi_dang_quet_va_khong_co_wifi() {
  SetupPageData d;
  d.form = good();
  d.error = "Cổng sai";
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "role=\"alert\">Cổng sai"));
  TEST_ASSERT_FALSE(has(renderSetupPage({}), "role=\"alert\""));
  d.scanning = true;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "Đang quét"));
  size_t sk = 0;  // đủ sáu hàng khung để cao bằng danh sách đầy đủ, quét xong trang không giật
  const std::string scanning = renderSetupPage(d);
  for (size_t pos = scanning.find("class=\"sk\""); pos != std::string::npos; pos = scanning.find("class=\"sk\"", pos + 1)) ++sk;
  TEST_ASSERT_EQUAL(6, sk);
  d.scanning = false;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "Không thấy mạng nào"));
}

void test_trang_dang_noi_hoi_ket_qua_va_thoat_ky_tu() {
  std::string html = renderApplyPage("<guard>");
  TEST_ASSERT_TRUE(has(html, "Đang nối WiFi và broker"));
  TEST_ASSERT_TRUE(has(html, "&lt;guard&gt;"));
  TEST_ASSERT_TRUE(has(html, "/status"));        // tự hỏi kết quả
  TEST_ASSERT_TRUE(has(html, "location.replace('/?r='"));  // thất bại thì quay về form
}

// Trang đến từ file HTML trong src/shared/setup/web/, chỗ {{tên}} được điền lúc chạy.
void test_trang_dien_het_cho_trong_khong_con_dau_ngoac_kep_nao() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form = {"Nha-Hoang", "mk", "192.168.1.5", 1883, "domisen", "mk2"};
  d.networks = {{"Nha-Hoang", -50, true}};
  d.error = "Cổng sai";
  for (const std::string& html : {renderSetupPage(d), renderSetupPage({}), renderApplyPage("guard")}) {
    TEST_ASSERT_FALSE(has(html, "{{"));
    TEST_ASSERT_FALSE(has(html, "<!--"));  // chú thích trong file HTML không đi vào firmware
  }
}

void test_ten_wifi_giong_cho_trong_chi_hien_nguyen_chu_khong_bi_thay() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form.host = "broker.local";
  d.networks = {{"{{host}}", -40, true}, {"{{node}}x", -60, true}};
  const std::string html = renderSetupPage(d);
  TEST_ASSERT_TRUE(has(html, "data-ssid=\"{{host}}\""));  // vẫn là chữ "{{host}}", không thành broker.local
  TEST_ASSERT_TRUE(has(html, "data-ssid=\"{{node}}x\""));
}

void test_thoat_html() { TEST_ASSERT_EQUAL_STRING("&amp;&lt;&gt;&quot;&#39;ok", htmlEscape("&<>\"'ok").c_str()); }

// ---------- khi nào mở, đóng WiFi cấu hình ----------

static SetupPortalPolicy::Input at(uint32_t ms, bool up, bool cfg = true, bool btn = false) { return {ms, up, cfg, btn}; }

void test_khong_mo_khi_wifi_nhanh_chong_nen_noi_duoc() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, false)));
  TEST_ASSERT_FALSE(p.update(at(30000, false)));
  TEST_ASSERT_FALSE(p.update(at(40000, true)));
  TEST_ASSERT_FALSE(p.update(at(200000, true)));
}

void test_mo_khi_mat_wifi_du_mot_phut() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, false)));
  TEST_ASSERT_FALSE(p.update(at(59999, false)));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_TRUE(p.open());
}

void test_dang_chay_binh_thuong_roi_mat_wifi_dem_tu_luc_mat() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, true)));
  TEST_ASSERT_FALSE(p.update(at(500000, true)));
  TEST_ASSERT_FALSE(p.update(at(500001, false)));
  TEST_ASSERT_FALSE(p.update(at(559000, false)));
  TEST_ASSERT_TRUE(p.update(at(560001, false)));
}

void test_chua_co_cau_hinh_thi_mo_ngay_va_khong_tu_dong()  {
  SetupPortalPolicy p;
  TEST_ASSERT_TRUE(p.update(at(0, false, false)));
  TEST_ASSERT_TRUE(p.update(at(kPortalMaxOpenMs * 3, false, false)));
}

void test_mo_tu_dong_thi_dong_khi_wifi_noi_lai_du_30_giay() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_TRUE(p.update(at(70000, true)));
  TEST_ASSERT_TRUE(p.update(at(99999, true)));
  TEST_ASSERT_FALSE(p.update(at(100000, true)));
}

void test_giu_nut_du_3_giay_thi_mo_thu_cong_va_khong_tu_dong_khi_co_wifi() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(1000, true, true, true)));
  TEST_ASSERT_FALSE(p.update(at(3999, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(4000, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(4100, true, true, false)));
  TEST_ASSERT_TRUE(p.update(at(4000 + 200000, true)));  // WiFi vẫn tốt: mở thủ công thì ở lại
}

void test_nha_nut_giua_chung_thi_khong_tinh() {
  SetupPortalPolicy p;
  p.update(at(0, true, true, true));
  p.update(at(2000, true, true, false));
  TEST_ASSERT_FALSE(p.update(at(2500, true, true, true)));
  TEST_ASSERT_FALSE(p.update(at(5000, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(5500, true, true, true)));
}

void test_mo_thu_cong_het_10_phut_thi_dong() {
  SetupPortalPolicy p;
  p.update(at(0, true, true, true));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs + 1000, true)));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs + kPortalMaxOpenMs - 1, true)));
  TEST_ASSERT_FALSE(p.update(at(kButtonHoldMs + kPortalMaxOpenMs, true)));
}

void test_luu_xong_thi_giu_mo_de_bao_ket_qua_roi_dong_khi_noi_duoc() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  p.markSaved(65000);
  TEST_ASSERT_TRUE(p.open());                       // vẫn mở để trang báo kết quả
  TEST_ASSERT_TRUE(p.update(at(65001, false)));
  TEST_ASSERT_TRUE(p.update(at(70000, true)));      // nối được WiFi nhưng mở thủ công nên không tự đóng
  TEST_ASSERT_TRUE(p.update(at(120000, true)));
  p.close(125000);                                   // trang đã báo xong
  TEST_ASSERT_FALSE(p.update(at(125001, true)));
  TEST_ASSERT_FALSE(p.update(at(125001 + 60000, true)));  // WiFi vẫn tốt thì không mở lại
}

void test_luu_xong_ma_noi_khong_duoc_thi_van_mo_cho_sua_roi_het_gio_thi_dong() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  p.markSaved(65000);
  TEST_ASSERT_TRUE(p.update(at(65000 + 120000, false)));        // nối hỏng nhiều phút, form vẫn đó để sửa
  TEST_ASSERT_FALSE(p.update(at(65000 + kPortalMaxOpenMs, false)));  // không ai làm gì thì tới giờ đóng
}

void test_dong_xong_ma_mat_wifi_thi_mot_phut_sau_mo_lai() {
  SetupPortalPolicy p;
  p.update(at(0, true));
  p.markSaved(1000);
  p.close(6000);
  TEST_ASSERT_FALSE(p.update(at(6001, false)));
  TEST_ASSERT_FALSE(p.update(at(6001 + 59000, false)));
  TEST_ASSERT_TRUE(p.update(at(6001 + 60000, false)));
}

// ---------- theo dõi kết quả nối sau khi lưu ----------
void test_theo_doi_noi_duoc_ca_wifi_va_broker() {
  ApplyTracker t;
  TEST_ASSERT_EQUAL(ApplyState::Idle, t.state());
  t.start(1000);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(2000, false, false));
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(5000, true, false));  // mới có WiFi, chờ broker
  TEST_ASSERT_EQUAL(ApplyState::Connected, t.update(7000, true, true));
  TEST_ASSERT_FALSE(t.closeDue(7000 + kCloseAfterConnectedMs - 1));
  TEST_ASSERT_TRUE(t.closeDue(7000 + kCloseAfterConnectedMs));
  t.reset();
  TEST_ASSERT_FALSE(t.closeDue(99999));  // đã đóng thì không báo đóng lại mỗi vòng
}

void test_theo_doi_khong_co_wifi_het_gio_thi_bao_loi_wifi() {
  ApplyTracker t;
  t.start(0);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(kApplyTimeoutMs - 1, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(kApplyTimeoutMs, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(kApplyTimeoutMs + 1, true, true));  // kết quả đã chốt, giữ nguyên
  TEST_ASSERT_FALSE(t.closeDue(999999));
}

void test_theo_doi_co_wifi_ma_khong_co_broker_het_gio_thi_bao_loi_broker() {
  ApplyTracker t;
  t.start(0);
  t.update(4000, true, false);
  TEST_ASSERT_EQUAL(ApplyState::BrokerFailed, t.update(kApplyTimeoutMs, true, false));
}

void test_theo_doi_chay_dung_khi_millis_quay_vong() {
  ApplyTracker t;
  const uint32_t start = 0xFFFFFFFFu - 5000;
  t.start(start);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(start + 19999, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(start + kApplyTimeoutMs, false, false));
}

void test_ma_trang_thai_va_cau_bao_loi() {
  TEST_ASSERT_EQUAL_STRING("idle", applyStateCode(ApplyState::Idle));
  TEST_ASSERT_EQUAL_STRING("connecting", applyStateCode(ApplyState::Connecting));
  TEST_ASSERT_EQUAL_STRING("ok", applyStateCode(ApplyState::Connected));
  TEST_ASSERT_EQUAL_STRING("wifi", applyStateCode(ApplyState::WifiFailed));
  TEST_ASSERT_EQUAL_STRING("broker", applyStateCode(ApplyState::BrokerFailed));
  TEST_ASSERT_TRUE(has(applyFailureText("wifi"), "tên và mật khẩu"));
  TEST_ASSERT_TRUE(has(applyFailureText("broker"), "không nối được broker"));
  TEST_ASSERT_EQUAL_STRING("", applyFailureText("<script>x</script>").c_str());  // mã lạ: không lặp lại chữ người ngoài gửi
  TEST_ASSERT_EQUAL_STRING("", applyFailureText("").c_str());
}

void test_dong_do_het_gio_thi_lai_dem_mot_phut_moi_mo_lai() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_FALSE(p.update(at(60000 + kPortalMaxOpenMs, false)));
  TEST_ASSERT_FALSE(p.update(at(60000 + kPortalMaxOpenMs + 59999, false)));
  TEST_ASSERT_TRUE(p.update(at(60000 + kPortalMaxOpenMs + 60000, false)));
}

void test_millis_quay_vong() {
  SetupPortalPolicy p;
  const uint32_t start = 0xFFFFFFFFu - 10000u;
  p.update(at(start, false));
  TEST_ASSERT_FALSE(p.update(at(start + 59000u, false)));
  TEST_ASSERT_TRUE(p.update(at(start + 60000u, false)));  // đã quay vòng qua 0
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_cau_hinh_hop_le);
  RUN_TEST(test_wifi_khong_mat_khau_va_broker_khong_mat_khau_van_hop_le);
  RUN_TEST(test_ten_wifi_rong_hoac_qua_dai);
  RUN_TEST(test_mat_khau_wifi_phai_tu_8_den_63);
  RUN_TEST(test_dia_chi_broker);
  RUN_TEST(test_tai_khoan_mqtt);
  RUN_TEST(test_moi_loi_co_cau_bao_tieng_viet_con_none_thi_rong);
  RUN_TEST(test_ten_mdns);
  RUN_TEST(test_form_hop_le_cat_khoang_trang_dau_cuoi_nhung_giu_mat_khau);
  RUN_TEST(test_form_cong_khong_hop_le);
  RUN_TEST(test_form_bao_loi_dung_thu_tu_wifi_roi_broker_roi_cong);
  RUN_TEST(test_dung_cau_hinh_da_luu_neu_hop_le_khong_thi_mac_dinh);
  RUN_TEST(test_mat_khau_de_trong_giu_mat_khau_cu_khi_ten_khong_doi);
  RUN_TEST(test_mat_khau_de_trong_la_khong_co_mat_khau_khi_doi_ten);
  RUN_TEST(test_mat_khau_moi_nhap_thi_dung_mat_khau_moi);
  RUN_TEST(test_doi_dia_chi_hoac_cong_broker_thi_khong_giu_mat_khau_mqtt);
  RUN_TEST(test_doi_broker_ma_de_trong_mat_khau_thi_bao_nhap_lai);
  RUN_TEST(test_khong_giu_mat_khau_mqtt_khi_khong_co_ten_dang_nhap);
  RUN_TEST(test_kho_luu_gia);
  RUN_TEST(test_trang_dien_san_gia_tri_va_goi_y_wifi_manh_nhat_truoc);
  RUN_TEST(test_trang_co_tieu_de_va_logo);
  RUN_TEST(test_trang_chi_hien_toi_da_hai_muoi_mang);
  RUN_TEST(test_trang_tu_tai_lai_khi_dang_quet);
  RUN_TEST(test_trang_khong_chen_thang_chu_nguy_hiem);
  RUN_TEST(test_trang_bao_loi_dang_quet_va_khong_co_wifi);
  RUN_TEST(test_trang_dang_noi_hoi_ket_qua_va_thoat_ky_tu);
  RUN_TEST(test_trang_dien_het_cho_trong_khong_con_dau_ngoac_kep_nao);
  RUN_TEST(test_ten_wifi_giong_cho_trong_chi_hien_nguyen_chu_khong_bi_thay);
  RUN_TEST(test_thoat_html);
  RUN_TEST(test_khong_mo_khi_wifi_nhanh_chong_nen_noi_duoc);
  RUN_TEST(test_mo_khi_mat_wifi_du_mot_phut);
  RUN_TEST(test_dang_chay_binh_thuong_roi_mat_wifi_dem_tu_luc_mat);
  RUN_TEST(test_chua_co_cau_hinh_thi_mo_ngay_va_khong_tu_dong);
  RUN_TEST(test_mo_tu_dong_thi_dong_khi_wifi_noi_lai_du_30_giay);
  RUN_TEST(test_giu_nut_du_3_giay_thi_mo_thu_cong_va_khong_tu_dong_khi_co_wifi);
  RUN_TEST(test_nha_nut_giua_chung_thi_khong_tinh);
  RUN_TEST(test_mo_thu_cong_het_10_phut_thi_dong);
  RUN_TEST(test_luu_xong_thi_giu_mo_de_bao_ket_qua_roi_dong_khi_noi_duoc);
  RUN_TEST(test_luu_xong_ma_noi_khong_duoc_thi_van_mo_cho_sua_roi_het_gio_thi_dong);
  RUN_TEST(test_dong_xong_ma_mat_wifi_thi_mot_phut_sau_mo_lai);
  RUN_TEST(test_theo_doi_noi_duoc_ca_wifi_va_broker);
  RUN_TEST(test_theo_doi_khong_co_wifi_het_gio_thi_bao_loi_wifi);
  RUN_TEST(test_theo_doi_co_wifi_ma_khong_co_broker_het_gio_thi_bao_loi_broker);
  RUN_TEST(test_theo_doi_chay_dung_khi_millis_quay_vong);
  RUN_TEST(test_ma_trang_thai_va_cau_bao_loi);
  RUN_TEST(test_dong_do_het_gio_thi_lai_dem_mot_phut_moi_mo_lai);
  RUN_TEST(test_millis_quay_vong);
  return UNITY_END();
}
