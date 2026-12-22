#include <shared/core/Fan.h>
#include <shared/core/Gas.h>
#include <shared/core/Hysteresis.h>
#include <shared/core/LightSensor.h>
#include <shared/core/LinkRecovery.h>
#include <shared/core/Light.h>
#include <shared/core/DisplayText.h>

#include <shared/core/Servo.h>
#include <unity.h>

using namespace domisen::core;

void setUp() {}
void tearDown() {}

void test_defaults_to_off_at_level_100() {
  LightState s;
  TEST_ASSERT_FALSE(s.on);
  TEST_ASSERT_EQUAL(100, s.level);
}

void test_turning_on_uses_remembered_level() {
  LightState s = applyLightCommand({}, std::nullopt, 40);
  s = applyLightCommand(s, false, std::nullopt);
  s = applyLightCommand(s, true, std::nullopt);
  TEST_ASSERT_TRUE(s.on);
  TEST_ASSERT_EQUAL(40, s.level);
}

void test_level_only_turns_on() {
  LightState s = applyLightCommand({}, std::nullopt, 70);
  TEST_ASSERT_TRUE(s.on);
  TEST_ASSERT_EQUAL(70, s.level);
}

void test_level_0_turns_off_and_keeps_level() {
  LightState s = applyLightCommand({}, true, 60);
  s = applyLightCommand(s, std::nullopt, 0);
  TEST_ASSERT_FALSE(s.on);
  TEST_ASSERT_EQUAL(60, s.level);
}

void test_explicit_on_wins_over_level() {
  LightState s = applyLightCommand({}, false, 80);
  TEST_ASSERT_FALSE(s.on);
  TEST_ASSERT_EQUAL(80, s.level);
}

void test_level_is_clamped() {
  TEST_ASSERT_EQUAL(100, applyLightCommand({}, std::nullopt, 500).level);
  TEST_ASSERT_FALSE(applyLightCommand({}, std::nullopt, -5).on);
}

void test_gamma_duty() {
  TEST_ASSERT_EQUAL_FLOAT(0.0f, lightDuty({false, 100}));
  TEST_ASSERT_EQUAL_FLOAT(1.0f, lightDuty({true, 100}));
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.2176f, lightDuty({true, 50}));
}

void test_display_text_accepts_one_and_four_lines() {
  std::vector<std::string> lines;
  std::string error;
  TEST_ASSERT_TRUE(splitDisplayText("Xin chao", lines, error));
  TEST_ASSERT_EQUAL(1, lines.size());
  TEST_ASSERT_EQUAL_STRING("Xin chao", lines[0].c_str());
  TEST_ASSERT_TRUE(splitDisplayText("Dong 1\nDong 2\nDong 3\nDong 4", lines, error));
  TEST_ASSERT_EQUAL(4, lines.size());
  TEST_ASSERT_EQUAL_STRING("Dong 4", lines[3].c_str());
}

void test_display_text_limits_16_characters() {
  std::vector<std::string> lines;
  std::string error;
  TEST_ASSERT_TRUE(splitDisplayText("1234567890123456", lines, error));
  TEST_ASSERT_EQUAL(16, lines[0].size());
  TEST_ASSERT_FALSE(splitDisplayText("12345678901234567", lines, error));
  TEST_ASSERT_TRUE(error.find("16") != std::string::npos);
  TEST_ASSERT_EQUAL(0, lines.size());
}

void test_display_text_rejects_more_than_four_lines() {
  std::vector<std::string> lines;
  std::string error;
  TEST_ASSERT_FALSE(splitDisplayText("1\n2\n3\n4\n5", lines, error));
  TEST_ASSERT_TRUE(error.find("4") != std::string::npos);
}

void test_display_text_accepts_empty_and_printable_ascii() {
  std::vector<std::string> lines{"old"};
  std::string error;
  TEST_ASSERT_TRUE(splitDisplayText("", lines, error));
  TEST_ASSERT_EQUAL(0, lines.size());
  TEST_ASSERT_TRUE(splitDisplayText(" !~", lines, error));
  TEST_ASSERT_EQUAL_STRING(" !~", lines[0].c_str());
  TEST_ASSERT_FALSE(splitDisplayText("A\tB", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("A\x7f", lines, error));
}

void test_display_text_accepts_vietnamese_and_counts_characters() {
  std::vector<std::string> lines;
  std::string error;
  TEST_ASSERT_TRUE(splitDisplayText("Xin chào", lines, error));
  TEST_ASSERT_EQUAL_STRING("Xin chào", lines[0].c_str());
  TEST_ASSERT_TRUE(splitDisplayText("Đèn phòng khách\nBật", lines, error));
  TEST_ASSERT_EQUAL(2, lines.size());
  TEST_ASSERT_TRUE(splitDisplayText("ẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠ", lines, error));
  TEST_ASSERT_EQUAL_STRING("ẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠ", lines[0].c_str());
  TEST_ASSERT_FALSE(splitDisplayText("ẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠẠ", lines, error));
  TEST_ASSERT_TRUE(error.find("16") != std::string::npos);
}

void test_display_text_accepts_every_vietnamese_letter() {
  static const char* const kLetterRows[] = {
    "aàáảãạăằắẳẵặâầấẩ",
    "ẫậeèéẻẽẹêềếểễệiì",
    "íỉĩịoòóỏõọôồốổỗộ",
    "ơờớởỡợuùúủũụưừứử",
    "ữựyỳýỷỹỵAÀÁẢÃẠĂẰ",
    "ẮẲẴẶÂẦẤẨẪẬEÈÉẺẼẸ",
    "ÊỀẾỂỄỆIÌÍỈĨỊOÒÓỎ",
    "ÕỌÔỒỐỔỖỘƠỜỚỞỠỢUÙ",
    "ÚỦŨỤƯỪỨỬỮỰYỲÝỶỸỴ",
    "đĐ",
  };
  for (const char* row : kLetterRows) {
    std::vector<std::string> lines;
    std::string error;
    TEST_ASSERT_TRUE_MESSAGE(splitDisplayText(row, lines, error), row);
    TEST_ASSERT_EQUAL(1, lines.size());
  }
}

void test_display_text_rejects_unsupported_characters_and_bad_utf8() {
  std::vector<std::string> lines;
  std::string error;
  TEST_ASSERT_FALSE(splitDisplayText("a\xCC\x81", lines, error));
  TEST_ASSERT_TRUE(error.find("ASCII") != std::string::npos);
  TEST_ASSERT_FALSE(splitDisplayText("ñ", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("€", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("\xF0\x9F\x98\x80", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("\xC3", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("\xC0\xA0", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("\xE0\x80\xA0", lines, error));
  TEST_ASSERT_FALSE(splitDisplayText("\xFF", lines, error));
}

void test_gas_alarm_turns_on_at_on_threshold() {
  TEST_ASSERT_FALSE(gasAlarm(false, 1999, 2000, 1800));
  TEST_ASSERT_TRUE(gasAlarm(false, 2000, 2000, 1800));
  TEST_ASSERT_TRUE(gasAlarm(false, 4095, 2000, 1800));
}

void test_gas_alarm_turns_off_only_below_off_threshold() {
  TEST_ASSERT_TRUE(gasAlarm(true, 1800, 2000, 1800));
  TEST_ASSERT_FALSE(gasAlarm(true, 1799, 2000, 1800));
  TEST_ASSERT_FALSE(gasAlarm(true, 0, 2000, 1800));
}

void test_gas_alarm_holds_between_thresholds() {
  TEST_ASSERT_FALSE(gasAlarm(false, 1900, 2000, 1800));
  TEST_ASSERT_TRUE(gasAlarm(true, 1900, 2000, 1800));
}

void test_hysteresis_above_turns_on_at_on_and_off_below_off() {
  TEST_ASSERT_FALSE(hysteresisAbove(false, 99, 100, 80));
  TEST_ASSERT_TRUE(hysteresisAbove(false, 100, 100, 80));
  TEST_ASSERT_TRUE(hysteresisAbove(true, 80, 100, 80));
  TEST_ASSERT_FALSE(hysteresisAbove(true, 79, 100, 80));
  TEST_ASSERT_TRUE(hysteresisAbove(true, 90, 100, 80));
  TEST_ASSERT_FALSE(hysteresisAbove(false, 90, 100, 80));
}

void test_hysteresis_below_turns_on_below_on_and_off_at_off() {
  TEST_ASSERT_TRUE(hysteresisBelow(false, 799, 800, 1200));
  TEST_ASSERT_FALSE(hysteresisBelow(false, 800, 800, 1200));
  TEST_ASSERT_TRUE(hysteresisBelow(true, 1199, 800, 1200));
  TEST_ASSERT_FALSE(hysteresisBelow(true, 1200, 800, 1200));
  TEST_ASSERT_TRUE(hysteresisBelow(true, 1000, 800, 1200));
  TEST_ASSERT_FALSE(hysteresisBelow(false, 1000, 800, 1200));
}

void test_light_sensor_normalizes_ao_direction() {
  TEST_ASSERT_EQUAL(1000, normalizeLight(1000, false));
  TEST_ASSERT_EQUAL(3095, normalizeLight(1000, true));
  TEST_ASSERT_EQUAL(4095, normalizeLight(0, true));
  TEST_ASSERT_EQUAL(0, normalizeLight(4095, true));
  TEST_ASSERT_EQUAL(4095, normalizeLight(5000, false));
  TEST_ASSERT_EQUAL(0, normalizeLight(-5, false));
}

void test_light_sensor_dark_has_hysteresis() {
  TEST_ASSERT_TRUE(lightIsDark(false, 799, 800, 1200));
  TEST_ASSERT_FALSE(lightIsDark(false, 800, 800, 1200));
  TEST_ASSERT_TRUE(lightIsDark(true, 1100, 800, 1200));
  TEST_ASSERT_FALSE(lightIsDark(true, 1200, 800, 1200));
}

void test_servo_duty_at_three_angles() {
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.025f, servoDuty(0.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.0725f, servoDuty(90.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.12f, servoDuty(180.0f));
}

void test_servo_angle_is_clamped() {
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.025f, servoDuty(-30.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.12f, servoDuty(200.0f));
}

void test_fan_duty_off_is_0() {
  TEST_ASSERT_EQUAL_FLOAT(0.0f, fanDuty({}, 0.3f));
  LightState s = applyLightCommand({}, true, 40);
  s = applyLightCommand(s, false, std::nullopt);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, fanDuty(s, 0.3f));
}

void test_fan_duty_is_linear_from_min_to_1() {
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 1.0f, fanDuty(applyLightCommand({}, true, std::nullopt), 0.3f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.65f, fanDuty(applyLightCommand({}, true, 50), 0.3f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.307f, fanDuty(applyLightCommand({}, true, 1), 0.3f));
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.5f, fanDuty(applyLightCommand({}, true, 50), 0.0f));
}

void test_fan_kick_start_only_from_stopped_to_low_duty() {
  TEST_ASSERT_TRUE(fanNeedsKick(0.0f, 0.307f));
  TEST_ASSERT_FALSE(fanNeedsKick(0.5f, 0.307f));
  TEST_ASSERT_FALSE(fanNeedsKick(0.0f, 1.0f));
  TEST_ASSERT_FALSE(fanNeedsKick(0.0f, 0.0f));
}

void test_link_recovery_waits_until_due() {
  TEST_ASSERT_FALSE(domisen::core::shouldRecoverLink(29999, 0, 0, 30000));
}

void test_link_recovery_runs_when_due() {
  TEST_ASSERT_TRUE(domisen::core::shouldRecoverLink(30000, 0, 0, 30000));
}

void test_link_recovery_does_not_repeat_too_soon() {
  TEST_ASSERT_FALSE(domisen::core::shouldRecoverLink(59999, 0, 30000, 30000));
  TEST_ASSERT_TRUE(domisen::core::shouldRecoverLink(60000, 0, 30000, 30000));
}

void test_link_recovery_restarts_after_reconnect() {
  TEST_ASSERT_FALSE(domisen::core::shouldRecoverLink(120000, 100000, 30000, 30000));
}

void test_link_recovery_survives_millis_wrap() {
  const unsigned long nearWrap = 0xFFFFFFFFul - 5000;
  TEST_ASSERT_FALSE(domisen::core::shouldRecoverLink(nearWrap + 20000, nearWrap, nearWrap, 30000));
  TEST_ASSERT_TRUE(domisen::core::shouldRecoverLink(nearWrap + 30000, nearWrap, nearWrap, 30000));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_defaults_to_off_at_level_100);
  RUN_TEST(test_turning_on_uses_remembered_level);
  RUN_TEST(test_level_only_turns_on);
  RUN_TEST(test_level_0_turns_off_and_keeps_level);
  RUN_TEST(test_explicit_on_wins_over_level);
  RUN_TEST(test_level_is_clamped);
  RUN_TEST(test_gamma_duty);
  RUN_TEST(test_display_text_accepts_one_and_four_lines);
  RUN_TEST(test_hysteresis_above_turns_on_at_on_and_off_below_off);
  RUN_TEST(test_hysteresis_below_turns_on_below_on_and_off_at_off);
  RUN_TEST(test_light_sensor_normalizes_ao_direction);
  RUN_TEST(test_light_sensor_dark_has_hysteresis);
  RUN_TEST(test_gas_alarm_turns_on_at_on_threshold);
  RUN_TEST(test_gas_alarm_turns_off_only_below_off_threshold);
  RUN_TEST(test_gas_alarm_holds_between_thresholds);
  RUN_TEST(test_display_text_limits_16_characters);
  RUN_TEST(test_display_text_rejects_more_than_four_lines);
  RUN_TEST(test_display_text_accepts_empty_and_printable_ascii);
  RUN_TEST(test_display_text_accepts_vietnamese_and_counts_characters);
  RUN_TEST(test_display_text_accepts_every_vietnamese_letter);
  RUN_TEST(test_display_text_rejects_unsupported_characters_and_bad_utf8);

  RUN_TEST(test_fan_duty_off_is_0);
  RUN_TEST(test_fan_duty_is_linear_from_min_to_1);
  RUN_TEST(test_fan_kick_start_only_from_stopped_to_low_duty);
  RUN_TEST(test_servo_duty_at_three_angles);
  RUN_TEST(test_servo_angle_is_clamped);
  RUN_TEST(test_link_recovery_waits_until_due);
  RUN_TEST(test_link_recovery_runs_when_due);
  RUN_TEST(test_link_recovery_does_not_repeat_too_soon);
  RUN_TEST(test_link_recovery_restarts_after_reconnect);
  RUN_TEST(test_link_recovery_survives_millis_wrap);
  return UNITY_END();
}
