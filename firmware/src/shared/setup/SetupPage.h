#pragma once
#include <shared/setup/NetConfig.h>

#include <string>
#include <vector>

namespace domisen::setup {

struct ScannedNetwork {
  std::string ssid;
  int rssi = 0;
  bool secure = true;
};

struct SetupPageData {
  std::string nodeName;
  NetConfig form;
  std::vector<ScannedNetwork> networks;
  bool scanning = false;
  bool scanFailed = false;
  std::string error;
};

std::string htmlEscape(const std::string& text);

std::string renderSetupPage(const SetupPageData& data);
std::string renderApplyPage(const std::string& nodeName);

}
