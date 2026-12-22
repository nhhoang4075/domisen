#pragma once
#include <string>

namespace domisen::protocol {

inline const std::string kRoot = "domisen";

inline std::string cmdTopic(const std::string& deviceId) { return kRoot + "/" + deviceId + "/cmd"; }
inline std::string stateTopic(const std::string& deviceId) { return kRoot + "/" + deviceId + "/state"; }
inline std::string errorTopic(const std::string& deviceId) { return kRoot + "/" + deviceId + "/error"; }

inline std::string nodeStatusTopic(const std::string& node) { return kRoot + "/node/" + node + "/status"; }
inline std::string nodeUptimeTopic(const std::string& node) { return kRoot + "/node/" + node + "/uptime"; }
inline std::string nodePingTopic(const std::string& node) { return kRoot + "/node/" + node + "/ping"; }
inline std::string nodePongTopic(const std::string& node) { return kRoot + "/node/" + node + "/pong"; }

}
