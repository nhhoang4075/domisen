#include <shared/protocol/BinarySensor.h>
#include <shared/protocol/CardReader.h>
#include <shared/protocol/Climate.h>
#include <shared/protocol/Display.h>
#include <shared/protocol/Gas.h>
#include <shared/protocol/LightSensor.h>
#include <shared/protocol/RainSensor.h>

#include <shared/protocol/Error.h>
#include <shared/protocol/Light.h>
#include <shared/protocol/Position.h>
#include <shared/protocol/Switch.h>
#include <shared/protocol/Topics.h>
#include <unity.h>

#include <vector>

using namespace domisen::protocol;

void setUp() {}
void tearDown() {}

void test_topics() {
  TEST_ASSERT_EQUAL_STRING("domisen/living/ceiling-light/cmd", cmdTopic("living/ceiling-light").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/living/ceiling-light/state", stateTopic("living/ceiling-light").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/living/ceiling-light/error", errorTopic("living/ceiling-light").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/node/guard/status", nodeStatusTopic("guard").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/node/comfort/uptime", nodeUptimeTopic("comfort").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/node/guard/ping", nodePingTopic("guard").c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/node/guard/pong", nodePongTopic("guard").c_str());
}

void test_decodes_full_command() {
  LightCommand c; std::string err;
  TEST_ASSERT_TRUE(decodeLightCommand("{\"on\":true,\"level\":80}", c, err));
  TEST_ASSERT_TRUE(c.on.has_value() && *c.on);
  TEST_ASSERT_TRUE(c.level.has_value());
  TEST_ASSERT_EQUAL(80, *c.level);
}

void test_decodes_partial_command() {
  LightCommand c; std::string err;
  TEST_ASSERT_TRUE(decodeLightCommand("{\"level\":40}", c, err));
  TEST_ASSERT_FALSE(c.on.has_value());
  TEST_ASSERT_EQUAL(40, *c.level);
  TEST_ASSERT_TRUE(decodeLightCommand("{\"on\":false}", c, err));
  TEST_ASSERT_FALSE(*c.on);
  TEST_ASSERT_FALSE(c.level.has_value());
}

void test_rejects_bad_command() {
  LightCommand c; std::string err;
  TEST_ASSERT_FALSE(decodeLightCommand("khong phai json", c, err));
  TEST_ASSERT_FALSE(decodeLightCommand("[1,2]", c, err));
  TEST_ASSERT_FALSE(decodeLightCommand("{}", c, err));
  TEST_ASSERT_FALSE(decodeLightCommand("{\"on\":\"yes\"}", c, err));
  TEST_ASSERT_FALSE(decodeLightCommand("{\"level\":\"cao\"}", c, err));
  TEST_ASSERT_FALSE(err.empty());
}

void test_encodes_state() {
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":80}", encodeLightState(true, 80).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", encodeLightState(false, 100).c_str());
}

void test_encodes_climate() {
  TEST_ASSERT_EQUAL_STRING("{\"temp\":27.5,\"humidity\":62}", encodeClimateState(27.5f, 62.0f).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"temp\":27.5,\"humidity\":61.3}", encodeClimateState(27.46f, 61.34f).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"temp\":-3.2,\"humidity\":100}", encodeClimateState(-3.24f, 100.0f).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"temp\":null,\"humidity\":null}", encodeClimateUnavailable().c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/living/climate/state", stateTopic("living/climate").c_str());
}

void test_encodes_binary_sensor() {
  TEST_ASSERT_EQUAL_STRING("{\"raining\":true}", encodeBinarySensorState("raining", true).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", encodeBinarySensorState("raining", false).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"raining\":null}", encodeBinarySensorUnknown("raining").c_str());
}

void test_encodes_card_reader() {
  TEST_ASSERT_EQUAL_STRING("{\"uid\":\"A3F2197C\"}", encodeCardReaderState("A3F2197C").c_str());
  TEST_ASSERT_EQUAL_STRING("{\"uid\":null}", encodeCardReaderEmpty().c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/entrance/card-reader/state", stateTopic("entrance/card-reader").c_str());
}

void test_decodes_switch_command() {
  bool on = false; std::string err;
  TEST_ASSERT_TRUE(decodeSwitchCommand("{\"on\":true}", on, err));
  TEST_ASSERT_TRUE(on);
  TEST_ASSERT_TRUE(decodeSwitchCommand("{\"on\":false}", on, err));
  TEST_ASSERT_FALSE(on);
}

void test_rejects_bad_switch_command() {
  bool on = true; std::string err;
  TEST_ASSERT_FALSE(decodeSwitchCommand("khong phai json", on, err));
  TEST_ASSERT_FALSE(decodeSwitchCommand("[true]", on, err));
  TEST_ASSERT_FALSE(decodeSwitchCommand("{}", on, err));
  TEST_ASSERT_FALSE(decodeSwitchCommand("{\"level\":50}", on, err));
  TEST_ASSERT_FALSE(decodeSwitchCommand("{\"on\":\"yes\"}", on, err));
  TEST_ASSERT_FALSE(decodeSwitchCommand("{\"on\":1}", on, err));
  TEST_ASSERT_TRUE(on);
  TEST_ASSERT_FALSE(err.empty());
}

void test_encodes_switch_state() {
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", encodeSwitchState(true).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", encodeSwitchState(false).c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/living/fan/cmd", cmdTopic("living/fan").c_str());
}

void test_encodes_error() {
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"hỏng\"}", encodeError("hỏng").c_str());
}

void test_display_decodes_text_command() {
  std::string text, error;
  TEST_ASSERT_TRUE(decodeDisplayCommand("{\"text\":\"Xin chao\"}", text, error));
  TEST_ASSERT_EQUAL_STRING("Xin chao", text.c_str());
  TEST_ASSERT_FALSE(decodeDisplayCommand("{}", text, error));
  TEST_ASSERT_FALSE(error.empty());
  TEST_ASSERT_FALSE(decodeDisplayCommand("{\"text\":1}", text, error));
  TEST_ASSERT_FALSE(error.empty());
  TEST_ASSERT_FALSE(decodeDisplayCommand("[\"Xin chao\"]", text, error));
  TEST_ASSERT_FALSE(error.empty());
}

void test_display_encodes_state() {
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"\"}", encodeDisplayState("").c_str());
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"Dong 1\\nDong 2\"}", encodeDisplayState("Dong 1\nDong 2").c_str());
}

void test_gas_encodes_state() {
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":1830,\"alarm\":true}", encodeGasState(1830, true).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":0,\"alarm\":false}", encodeGasState(0, false).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":null,\"alarm\":false}", encodeGasWarmup().c_str());
}

void test_rain_sensor_encodes_state() {
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":3920,\"raining\":false}", encodeRainSensorState(false, 3920).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":1200,\"raining\":true}", encodeRainSensorState(true, 1200).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":null,\"raining\":null}", encodeRainSensorUnavailable().c_str());
}

void test_light_sensor_encodes_state() {
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":2310,\"dark\":false}", encodeLightSensorState(2310, false).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":0,\"dark\":true}", encodeLightSensorState(0, true).c_str());
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":null,\"dark\":false}", encodeLightSensorUnavailable().c_str());
}

void test_decodes_position() {
  std::vector<std::string> names = {"closed", "open"};
  std::string pos = "closed", err;
  TEST_ASSERT_TRUE(decodePositionCommand("{\"position\":\"open\"}", names, pos, err));
  TEST_ASSERT_EQUAL_STRING("open", pos.c_str());
  TEST_ASSERT_TRUE(decodePositionCommand("{\"position\":\"closed\"}", names, pos, err));
  TEST_ASSERT_EQUAL_STRING("closed", pos.c_str());
}

void test_bad_position_lists_valid_names() {
  std::vector<std::string> names = {"closed", "open"};
  std::string pos = "open", err;
  const std::string expected = "position phải là một trong: closed, open";
  TEST_ASSERT_FALSE(decodePositionCommand("{}", names, pos, err));
  TEST_ASSERT_EQUAL_STRING(expected.c_str(), err.c_str());
  TEST_ASSERT_FALSE(decodePositionCommand("{\"position\":1}", names, pos, err));
  TEST_ASSERT_EQUAL_STRING(expected.c_str(), err.c_str());
  TEST_ASSERT_FALSE(decodePositionCommand("{\"position\":\"middle\"}", names, pos, err));
  TEST_ASSERT_EQUAL_STRING(expected.c_str(), err.c_str());
  TEST_ASSERT_FALSE(decodePositionCommand("khong phai json", names, pos, err));
  TEST_ASSERT_FALSE(decodePositionCommand("[\"open\"]", names, pos, err));
  TEST_ASSERT_EQUAL_STRING("open", pos.c_str());
}

void test_encodes_position() {
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"open\"}", encodePositionState("open").c_str());
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"closed\"}", encodePositionState("closed").c_str());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_topics);
  RUN_TEST(test_decodes_full_command);
  RUN_TEST(test_decodes_partial_command);
  RUN_TEST(test_rejects_bad_command);
  RUN_TEST(test_encodes_state);
  RUN_TEST(test_encodes_climate);
  RUN_TEST(test_encodes_binary_sensor);
  RUN_TEST(test_encodes_card_reader);
  RUN_TEST(test_decodes_switch_command);
  RUN_TEST(test_rejects_bad_switch_command);
  RUN_TEST(test_encodes_switch_state);
  RUN_TEST(test_encodes_error);
  RUN_TEST(test_display_decodes_text_command);
  RUN_TEST(test_display_encodes_state);

  RUN_TEST(test_gas_encodes_state);
  RUN_TEST(test_rain_sensor_encodes_state);
  RUN_TEST(test_light_sensor_encodes_state);
  RUN_TEST(test_decodes_position);
  RUN_TEST(test_bad_position_lists_valid_names);
  RUN_TEST(test_encodes_position);
  return UNITY_END();
}
