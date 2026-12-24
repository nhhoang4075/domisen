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

void test_home_brokers_use_plain_mqtt() {
  for (const char* host : {"192.168.1.5", "10.0.0.2", "172.16.0.9", "172.31.255.1", "169.254.1.1", "127.0.0.1",
                           "my-laptop.local", "MY-LAPTOP.LOCAL", "raspberrypi", "broker.lan", "broker.home"}) {
    TEST_ASSERT_FALSE_MESSAGE(needsTls(host), host);
  }
}

void test_brokers_outside_the_home_need_tls() {
  for (const char* host : {"mqtt.domisen.nguyenhuyhoang.work", "shinkansen.proxy.rlwy.net", "8.8.8.8", "172.32.0.1",
                           "172.15.0.1", "192.169.0.1", "10.example.com", "192.168.example.com"}) {
    TEST_ASSERT_TRUE_MESSAGE(needsTls(host), host);
  }
}

void test_config_valid() { TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(good())); }

void test_open_wifi_and_open_broker_are_valid() {
  NetConfig c = good();
  c.wifiPass = "";
  c.user = "";
  c.pass = "";
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_ssid_empty_or_too_long() {
  NetConfig c = good();
  c.wifiSsid = "";
  TEST_ASSERT_EQUAL(NetConfigError::SsidEmpty, validateNetConfig(c));
  c.wifiSsid = std::string(33, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::SsidTooLong, validateNetConfig(c));
  c.wifiSsid = std::string(32, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_wifi_password_must_be_8_to_63() {
  NetConfig c = good();
  c.wifiPass = "1234567";
  TEST_ASSERT_EQUAL(NetConfigError::WifiPassLength, validateNetConfig(c));
  c.wifiPass = std::string(64, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::WifiPassLength, validateNetConfig(c));
  c.wifiPass = std::string(63, 'a');
  TEST_ASSERT_EQUAL(NetConfigError::None, validateNetConfig(c));
}

void test_broker_host() {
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

void test_mqtt_account() {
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

void test_every_error_has_a_message_and_none_is_empty() {
  TEST_ASSERT_EQUAL_STRING("", netConfigErrorText(NetConfigError::None));
  for (NetConfigError e : {NetConfigError::SsidEmpty, NetConfigError::SsidTooLong, NetConfigError::WifiPassLength, NetConfigError::HostEmpty,
                           NetConfigError::HostInvalid, NetConfigError::PortInvalid, NetConfigError::UserTooLong,
                           NetConfigError::PassTooLong, NetConfigError::PassWithoutUser}) {
    TEST_ASSERT_TRUE(std::string(netConfigErrorText(e)).size() > 10);
  }
}

void test_mdns_name() {
  TEST_ASSERT_TRUE(isMdnsName("my-device.local"));
  TEST_ASSERT_TRUE(isMdnsName("My-Device.LOCAL"));
  TEST_ASSERT_FALSE(isMdnsName("192.168.1.5"));
  TEST_ASSERT_FALSE(isMdnsName("broker.example.com"));
  TEST_ASSERT_FALSE(isMdnsName(".local"));
  TEST_ASSERT_EQUAL_STRING("my-device", mdnsLabel("my-device.local").c_str());
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", mdnsLabel("192.168.1.5").c_str());
}

void test_form_trims_fields_but_keeps_passwords() {
  FormResult r = form({{"ssid", "  Nha-Hoang "}, {"wifi_pass", " pass 1234 "}, {"host", " 192.168.1.5 "}, {"port", " 1884 "}, {"user", " u "}, {"mqtt_pass", " p "}});
  TEST_ASSERT_EQUAL(NetConfigError::None, r.error);
  TEST_ASSERT_EQUAL_STRING("Nha-Hoang", r.config.wifiSsid.c_str());
  TEST_ASSERT_EQUAL_STRING(" pass 1234 ", r.config.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", r.config.host.c_str());
  TEST_ASSERT_EQUAL(1884, r.config.port);
  TEST_ASSERT_EQUAL_STRING("u", r.config.user.c_str());
  TEST_ASSERT_EQUAL_STRING(" p ", r.config.pass.c_str());
}

void test_form_invalid_port() {
  for (const char* bad : {"", "0", "65536", "abc", "18 83", "-1", "123456", "1883.5"}) {
    FormResult r = form({{"ssid", "x"}, {"host", "h"}, {"port", bad}});
    TEST_ASSERT_EQUAL_MESSAGE(NetConfigError::PortInvalid, r.error, bad);
  }
  TEST_ASSERT_EQUAL(NetConfigError::None, form({{"ssid", "x"}, {"host", "h"}, {"port", "65535"}}).error);
}

void test_form_reports_wifi_then_broker_then_port() {
  TEST_ASSERT_EQUAL(NetConfigError::SsidEmpty, form({{"host", "h"}, {"port", "abc"}}).error);
  TEST_ASSERT_EQUAL(NetConfigError::HostEmpty, form({{"ssid", "x"}, {"port", "abc"}}).error);
  TEST_ASSERT_EQUAL(NetConfigError::PortInvalid, form({{"ssid", "x"}, {"host", "h"}, {"port", "abc"}}).error);
}

void test_uses_saved_config_if_valid_else_default() {
  NetConfig defaults = {"Mac-dinh", "", "10.0.0.1", 1883, "", ""};
  TEST_ASSERT_EQUAL_STRING("Nha-Hoang", effectiveNetConfig(good(), defaults).wifiSsid.c_str());
  TEST_ASSERT_EQUAL_STRING("Mac-dinh", effectiveNetConfig(std::nullopt, defaults).wifiSsid.c_str());
  NetConfig broken = good();
  broken.host = "";
  TEST_ASSERT_EQUAL_STRING("Mac-dinh", effectiveNetConfig(broken, defaults).wifiSsid.c_str());
}

void test_empty_password_keeps_old_when_name_unchanged() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.wifiPass = "";
  in.pass = "";
  NetConfig out = mergeKeptSecrets(in, cur);
  TEST_ASSERT_EQUAL_STRING("matkhau123", out.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("bi-mat", out.pass.c_str());
}

void test_empty_password_means_none_when_name_changes() {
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

void test_new_password_replaces_old() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.wifiPass = "moi-12345";
  in.pass = "moi";
  NetConfig out = mergeKeptSecrets(in, cur);
  TEST_ASSERT_EQUAL_STRING("moi-12345", out.wifiPass.c_str());
  TEST_ASSERT_EQUAL_STRING("moi", out.pass.c_str());
}

void test_new_host_or_port_drops_mqtt_password() {
  NetConfig cur = good();
  NetConfig toHost = cur;
  toHost.pass = "";
  toHost.host = "192.168.9.9";
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(toHost, cur).pass.c_str());
  NetConfig toPort = cur;
  toPort.pass = "";
  toPort.port = 8883;
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(toPort, cur).pass.c_str());
  NetConfig onlyBroker = cur;
  onlyBroker.wifiPass = "";
  onlyBroker.host = "192.168.9.9";
  TEST_ASSERT_EQUAL_STRING("matkhau123", mergeKeptSecrets(onlyBroker, cur).wifiPass.c_str());
}

void test_new_broker_with_empty_password_asks_again() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.pass = "";
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));
  in.host = "192.168.9.9";
  TEST_ASSERT_EQUAL(NetConfigError::MqttPassNeedsRetype, checkKeptSecrets(in, cur));
  in.pass = "nhap-lai";
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));
  in.pass = "";
  in.user = "";
  TEST_ASSERT_EQUAL(NetConfigError::None, checkKeptSecrets(in, cur));
  TEST_ASSERT_TRUE(std::string(netConfigErrorText(NetConfigError::MqttPassNeedsRetype)).find("nhập lại mật khẩu MQTT") != std::string::npos);
}

void test_no_mqtt_password_without_user() {
  NetConfig cur = good();
  NetConfig in = cur;
  in.user = "";
  in.pass = "";
  TEST_ASSERT_EQUAL_STRING("", mergeKeptSecrets(in, cur).pass.c_str());
}

void test_fake_config_store() {
  domisen::adapters::fake::FakeNetConfigStore store;
  TEST_ASSERT_FALSE(store.load().has_value());
  TEST_ASSERT_TRUE(store.save(good()));
  TEST_ASSERT_EQUAL_STRING("192.168.1.5", store.load()->host.c_str());
  store.clear();
  TEST_ASSERT_FALSE(store.load().has_value());
}

static bool has(const std::string& text, const std::string& part) { return text.find(part) != std::string::npos; }

void test_page_prefills_values_and_lists_strongest_first() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form = good();
  d.networks = {{"Yeu", -80, true}, {"Manh", -40, true}, {"Manh", -70, true}, {"", -30, true}, {"Mo", -60, false}};
  std::string html = renderSetupPage(d);
  TEST_ASSERT_TRUE(has(html, "value=\"Nha-Hoang\""));
  TEST_ASSERT_TRUE(has(html, "value=\"192.168.1.5\""));
  TEST_ASSERT_TRUE(has(html, "value=\"1883\""));
  TEST_ASSERT_TRUE(has(html, "action=\"/save\""));
  const size_t strongest = html.find("data-ssid=\"Manh\"");
  const size_t open = html.find("data-ssid=\"Mo\"");
  const size_t weakest = html.find("data-ssid=\"Yeu\"");
  TEST_ASSERT_TRUE(strongest != std::string::npos && strongest < open && open < weakest);
  TEST_ASSERT_EQUAL(strongest, html.rfind("data-ssid=\"Manh\""));
  size_t locks = 0;
  for (size_t pos = html.find("class=\"lock\""); pos != std::string::npos; pos = html.find("class=\"lock\"", pos + 1)) ++locks;
  TEST_ASSERT_EQUAL(2, locks);
  TEST_ASSERT_FALSE(has(html, "data-ssid=\"\""));
}

void test_page_has_title_and_logo() {
  for (const std::string& html : {renderSetupPage({}), renderApplyPage("guard")}) {
    TEST_ASSERT_TRUE(has(html, "<title>Domisen | Cấu hình</title>"));
    TEST_ASSERT_TRUE(has(html, "<h1><svg"));
    TEST_ASSERT_TRUE(has(html, "rel=\"icon\""));
  }
}

void test_page_lists_at_most_twenty_networks() {
  SetupPageData d;
  for (int i = 0; i < 30; ++i) d.networks.push_back({"Mang" + std::to_string(100 + i), -40 - i, true});
  std::string html = renderSetupPage(d);
  size_t count = 0;
  for (size_t pos = html.find("data-ssid="); pos != std::string::npos; pos = html.find("data-ssid=", pos + 1)) ++count;
  TEST_ASSERT_EQUAL(20, count);
}

void test_page_reloads_while_scanning() {
  SetupPageData d;
  d.scanning = true;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "http-equiv=\"refresh\""));
  d.scanning = false;
  TEST_ASSERT_FALSE(has(renderSetupPage(d), "http-equiv=\"refresh\""));
}

void test_page_escapes_dangerous_text() {
  SetupPageData d;
  d.nodeName = "<b>x</b>";
  d.form = good();
  d.form.wifiSsid = "\"><script>alert(1)</script>";
  d.form.pass = "p\"q";
  d.networks = {{"</button><script>x</script>", -50, true}};
  d.error = "<i>lỗi</i>";
  std::string html = renderSetupPage(d);
  TEST_ASSERT_FALSE(has(html, "<script>alert"));
  TEST_ASSERT_FALSE(has(html, "<script>x"));
  TEST_ASSERT_FALSE(has(html, "<b>x</b>"));
  TEST_ASSERT_FALSE(has(html, "<i>lỗi</i>"));
  TEST_ASSERT_TRUE(has(html, "&lt;script&gt;"));
  TEST_ASSERT_TRUE(has(html, "p&quot;q"));
}

void test_page_shows_error_scanning_and_no_wifi() {
  SetupPageData d;
  d.form = good();
  d.error = "Cổng sai";
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "role=\"alert\">Cổng sai"));
  TEST_ASSERT_FALSE(has(renderSetupPage({}), "role=\"alert\""));
  d.scanning = true;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "Đang quét"));
  size_t sk = 0;
  const std::string scanning = renderSetupPage(d);
  for (size_t pos = scanning.find("class=\"sk\""); pos != std::string::npos; pos = scanning.find("class=\"sk\"", pos + 1)) ++sk;
  TEST_ASSERT_EQUAL(6, sk);
  d.scanning = false;
  TEST_ASSERT_TRUE(has(renderSetupPage(d), "Không thấy mạng nào"));
}

void test_page_tells_a_failed_scan_from_no_network() {
  SetupPageData d;
  d.scanFailed = true;
  const std::string failed = renderSetupPage(d);
  TEST_ASSERT_TRUE(has(failed, "Không quét được mạng"));
  TEST_ASSERT_FALSE(has(failed, "Không thấy mạng nào"));
  TEST_ASSERT_TRUE(has(failed, "Quét lại"));
}

void test_apply_page_polls_result_and_escapes() {
  std::string html = renderApplyPage("<guard>");
  TEST_ASSERT_TRUE(has(html, "Đang nối WiFi và broker"));
  TEST_ASSERT_TRUE(has(html, "&lt;guard&gt;"));
  TEST_ASSERT_TRUE(has(html, "/status"));
  TEST_ASSERT_TRUE(has(html, "location.replace('/?r='"));
}

void test_page_fills_every_placeholder() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form = {"Nha-Hoang", "mk", "192.168.1.5", 1883, "domisen", "mk2"};
  d.networks = {{"Nha-Hoang", -50, true}};
  d.error = "Cổng sai";
  for (const std::string& html : {renderSetupPage(d), renderSetupPage({}), renderApplyPage("guard")}) {
    TEST_ASSERT_FALSE(has(html, "{{"));
    TEST_ASSERT_FALSE(has(html, "<!--"));
  }
}

void test_ssid_like_placeholder_is_shown_literally() {
  SetupPageData d;
  d.nodeName = "guard";
  d.form.host = "broker.local";
  d.networks = {{"{{host}}", -40, true}, {"{{node}}x", -60, true}};
  const std::string html = renderSetupPage(d);
  TEST_ASSERT_TRUE(has(html, "data-ssid=\"{{host}}\""));
  TEST_ASSERT_TRUE(has(html, "data-ssid=\"{{node}}x\""));
}

void test_html_escape() { TEST_ASSERT_EQUAL_STRING("&amp;&lt;&gt;&quot;&#39;ok", htmlEscape("&<>\"'ok").c_str()); }

static SetupPortalPolicy::Input at(uint32_t ms, bool up, bool cfg = true, bool btn = false) { return {ms, up, cfg, btn}; }

void test_stays_closed_when_wifi_connects_quickly() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, false)));
  TEST_ASSERT_FALSE(p.update(at(30000, false)));
  TEST_ASSERT_FALSE(p.update(at(40000, true)));
  TEST_ASSERT_FALSE(p.update(at(200000, true)));
}

void test_opens_after_one_minute_without_wifi() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, false)));
  TEST_ASSERT_FALSE(p.update(at(59999, false)));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_TRUE(p.open());
}

void test_counts_from_the_moment_wifi_is_lost() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(0, true)));
  TEST_ASSERT_FALSE(p.update(at(500000, true)));
  TEST_ASSERT_FALSE(p.update(at(500001, false)));
  TEST_ASSERT_FALSE(p.update(at(559000, false)));
  TEST_ASSERT_TRUE(p.update(at(560001, false)));
}

void test_opens_at_once_without_config_and_not_automatic()  {
  SetupPortalPolicy p;
  TEST_ASSERT_TRUE(p.update(at(0, false, false)));
  TEST_ASSERT_TRUE(p.update(at(kPortalMaxOpenMs * 3, false, false)));
}

void test_automatic_portal_closes_after_30s_of_wifi() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_TRUE(p.update(at(70000, true)));
  TEST_ASSERT_TRUE(p.update(at(99999, true)));
  TEST_ASSERT_FALSE(p.update(at(100000, true)));
}

void test_holding_button_3s_opens_manually() {
  SetupPortalPolicy p;
  TEST_ASSERT_FALSE(p.update(at(1000, true, true, true)));
  TEST_ASSERT_FALSE(p.update(at(3999, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(4000, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(4100, true, true, false)));
  TEST_ASSERT_TRUE(p.update(at(4000 + 200000, true)));
}

void test_releasing_button_early_does_not_count() {
  SetupPortalPolicy p;
  p.update(at(0, true, true, true));
  p.update(at(2000, true, true, false));
  TEST_ASSERT_FALSE(p.update(at(2500, true, true, true)));
  TEST_ASSERT_FALSE(p.update(at(5000, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(5500, true, true, true)));
}

void test_manual_portal_closes_after_10_minutes() {
  SetupPortalPolicy p;
  p.update(at(0, true, true, true));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs, true, true, true)));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs + 1000, true)));
  TEST_ASSERT_TRUE(p.update(at(kButtonHoldMs + kPortalMaxOpenMs - 1, true)));
  TEST_ASSERT_FALSE(p.update(at(kButtonHoldMs + kPortalMaxOpenMs, true)));
}

void test_stays_open_after_save_then_closes_on_success() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  p.markSaved(65000);
  TEST_ASSERT_TRUE(p.open());
  TEST_ASSERT_TRUE(p.update(at(65001, false)));
  TEST_ASSERT_TRUE(p.update(at(70000, true)));
  TEST_ASSERT_TRUE(p.update(at(120000, true)));
  p.close(125000);
  TEST_ASSERT_FALSE(p.update(at(125001, true)));
  TEST_ASSERT_FALSE(p.update(at(125001 + 60000, true)));
}

void test_stays_open_after_failed_save_until_timeout() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  p.markSaved(65000);
  TEST_ASSERT_TRUE(p.update(at(65000 + 120000, false)));
  TEST_ASSERT_FALSE(p.update(at(65000 + kPortalMaxOpenMs, false)));
}

void test_reopens_a_minute_after_wifi_is_lost_again() {
  SetupPortalPolicy p;
  p.update(at(0, true));
  p.markSaved(1000);
  p.close(6000);
  TEST_ASSERT_FALSE(p.update(at(6001, false)));
  TEST_ASSERT_FALSE(p.update(at(6001 + 59000, false)));
  TEST_ASSERT_TRUE(p.update(at(6001 + 60000, false)));
}

void test_apply_connects_wifi_and_broker() {
  ApplyTracker t;
  TEST_ASSERT_EQUAL(ApplyState::Idle, t.state());
  t.start(1000);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(2000, false, false));
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(5000, true, false));
  TEST_ASSERT_EQUAL(ApplyState::Connected, t.update(7000, true, true));
  TEST_ASSERT_FALSE(t.closeDue(7000 + kCloseAfterConnectedMs - 1));
  TEST_ASSERT_TRUE(t.closeDue(7000 + kCloseAfterConnectedMs));
  t.reset();
  TEST_ASSERT_FALSE(t.closeDue(99999));
}

void test_apply_times_out_without_wifi() {
  ApplyTracker t;
  t.start(0);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(kApplyTimeoutMs - 1, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(kApplyTimeoutMs, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(kApplyTimeoutMs + 1, true, true));
  TEST_ASSERT_FALSE(t.closeDue(999999));
}

void test_apply_times_out_without_broker() {
  ApplyTracker t;
  t.start(0);
  t.update(4000, true, false);
  TEST_ASSERT_EQUAL(ApplyState::BrokerFailed, t.update(kApplyTimeoutMs, true, false));
}

void test_apply_survives_millis_wrap() {
  ApplyTracker t;
  const uint32_t start = 0xFFFFFFFFu - 5000;
  t.start(start);
  TEST_ASSERT_EQUAL(ApplyState::Connecting, t.update(start + 19999, false, false));
  TEST_ASSERT_EQUAL(ApplyState::WifiFailed, t.update(start + kApplyTimeoutMs, false, false));
}

void test_state_codes_and_failure_texts() {
  TEST_ASSERT_EQUAL_STRING("idle", applyStateCode(ApplyState::Idle));
  TEST_ASSERT_EQUAL_STRING("connecting", applyStateCode(ApplyState::Connecting));
  TEST_ASSERT_EQUAL_STRING("ok", applyStateCode(ApplyState::Connected));
  TEST_ASSERT_EQUAL_STRING("wifi", applyStateCode(ApplyState::WifiFailed));
  TEST_ASSERT_EQUAL_STRING("broker", applyStateCode(ApplyState::BrokerFailed));
  TEST_ASSERT_TRUE(has(applyFailureText("wifi"), "tên và mật khẩu"));
  TEST_ASSERT_TRUE(has(applyFailureText("broker"), "không nối được broker"));
  TEST_ASSERT_EQUAL_STRING("", applyFailureText("<script>x</script>").c_str());
  TEST_ASSERT_EQUAL_STRING("", applyFailureText("").c_str());
}

void test_after_timeout_waits_a_minute_to_reopen() {
  SetupPortalPolicy p;
  p.update(at(0, false));
  TEST_ASSERT_TRUE(p.update(at(60000, false)));
  TEST_ASSERT_FALSE(p.update(at(60000 + kPortalMaxOpenMs, false)));
  TEST_ASSERT_FALSE(p.update(at(60000 + kPortalMaxOpenMs + 59999, false)));
  TEST_ASSERT_TRUE(p.update(at(60000 + kPortalMaxOpenMs + 60000, false)));
}

void test_millis_wrap() {
  SetupPortalPolicy p;
  const uint32_t start = 0xFFFFFFFFu - 10000u;
  p.update(at(start, false));
  TEST_ASSERT_FALSE(p.update(at(start + 59000u, false)));
  TEST_ASSERT_TRUE(p.update(at(start + 60000u, false)));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_config_valid);
  RUN_TEST(test_open_wifi_and_open_broker_are_valid);
  RUN_TEST(test_ssid_empty_or_too_long);
  RUN_TEST(test_wifi_password_must_be_8_to_63);
  RUN_TEST(test_broker_host);
  RUN_TEST(test_mqtt_account);
  RUN_TEST(test_every_error_has_a_message_and_none_is_empty);
  RUN_TEST(test_mdns_name);
  RUN_TEST(test_form_trims_fields_but_keeps_passwords);
  RUN_TEST(test_form_invalid_port);
  RUN_TEST(test_form_reports_wifi_then_broker_then_port);
  RUN_TEST(test_uses_saved_config_if_valid_else_default);
  RUN_TEST(test_empty_password_keeps_old_when_name_unchanged);
  RUN_TEST(test_empty_password_means_none_when_name_changes);
  RUN_TEST(test_new_password_replaces_old);
  RUN_TEST(test_new_host_or_port_drops_mqtt_password);
  RUN_TEST(test_new_broker_with_empty_password_asks_again);
  RUN_TEST(test_no_mqtt_password_without_user);
  RUN_TEST(test_fake_config_store);
  RUN_TEST(test_page_prefills_values_and_lists_strongest_first);
  RUN_TEST(test_page_has_title_and_logo);
  RUN_TEST(test_page_lists_at_most_twenty_networks);
  RUN_TEST(test_page_reloads_while_scanning);
  RUN_TEST(test_page_escapes_dangerous_text);
  RUN_TEST(test_page_shows_error_scanning_and_no_wifi);
  RUN_TEST(test_page_tells_a_failed_scan_from_no_network);
  RUN_TEST(test_apply_page_polls_result_and_escapes);
  RUN_TEST(test_page_fills_every_placeholder);
  RUN_TEST(test_ssid_like_placeholder_is_shown_literally);
  RUN_TEST(test_html_escape);
  RUN_TEST(test_stays_closed_when_wifi_connects_quickly);
  RUN_TEST(test_opens_after_one_minute_without_wifi);
  RUN_TEST(test_counts_from_the_moment_wifi_is_lost);
  RUN_TEST(test_opens_at_once_without_config_and_not_automatic);
  RUN_TEST(test_automatic_portal_closes_after_30s_of_wifi);
  RUN_TEST(test_holding_button_3s_opens_manually);
  RUN_TEST(test_releasing_button_early_does_not_count);
  RUN_TEST(test_manual_portal_closes_after_10_minutes);
  RUN_TEST(test_stays_open_after_save_then_closes_on_success);
  RUN_TEST(test_stays_open_after_failed_save_until_timeout);
  RUN_TEST(test_reopens_a_minute_after_wifi_is_lost_again);
  RUN_TEST(test_apply_connects_wifi_and_broker);
  RUN_TEST(test_apply_times_out_without_wifi);
  RUN_TEST(test_apply_times_out_without_broker);
  RUN_TEST(test_apply_survives_millis_wrap);
  RUN_TEST(test_state_codes_and_failure_texts);
  RUN_TEST(test_after_timeout_waits_a_minute_to_reopen);
  RUN_TEST(test_millis_wrap);
  RUN_TEST(test_home_brokers_use_plain_mqtt);
  RUN_TEST(test_brokers_outside_the_home_need_tls);
  return UNITY_END();
}
