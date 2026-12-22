#include <shared/adapters_fake/FakeCardReader.h>
#include <shared/adapters_fake/FakeAnalogInput.h>
#include <shared/adapters_fake/FakeClimateSensor.h>
#include <shared/adapters_fake/FakeClock.h>
#include <shared/adapters_fake/FakeDigitalInput.h>
#include <shared/adapters_fake/FakeDigitalOutput.h>
#include <shared/adapters_fake/FakePwm.h>
#include <shared/adapters_fake/FakeTextDisplay.h>
#include <shared/adapters_fake/FakeTransport.h>
#include <shared/services/BinarySensorDevice.h>
#include <shared/services/CardReaderDevice.h>
#include <shared/services/ClimateDevice.h>
#include <shared/services/GasSafety.h>
#include <shared/services/GasSensorDevice.h>
#include <shared/services/LightSensorDevice.h>
#include <shared/services/RainSensorDevice.h>
#include <shared/services/DimmableLight.h>
#include <shared/services/DisplayDevice.h>
#include <shared/services/Hub.h>
#include <shared/services/PositionDevice.h>
#include <shared/services/SpeedFan.h>
#include <shared/services/SwitchDevice.h>
#include <shared/services/TouchToggle.h>
#include <unity.h>

using namespace domisen;
using adapters::fake::FakeCardReader;
using adapters::fake::FakeAnalogInput;
using adapters::fake::FakeClimateSensor;
using adapters::fake::FakeClock;
using adapters::fake::FakeDigitalInput;
using adapters::fake::FakeDigitalOutput;
using adapters::fake::FakePwm;
using adapters::fake::FakeTextDisplay;
using adapters::fake::FakeTransport;
using services::BinarySensorDevice;
using services::CardReaderDevice;
using services::ClimateDevice;
using services::GasSafety;
using services::GasSensorDevice;
using services::LightSensorDevice;
using services::RainSensorDevice;
using services::DimmableLight;
using services::DisplayDevice;
using services::Hub;
using services::PositionDevice;
using services::SpeedFan;
using services::SwitchDevice;
using services::TouchToggle;

static const char* CEILING_CMD = "domisen/living/ceiling-light/cmd";
static const char* CEILING_STATE = "domisen/living/ceiling-light/state";

struct Rig {
  FakeTransport transport;
  FakeClock clock;
  FakePwm ceilingPwm, nightPwm;
  DimmableLight ceiling{"living/ceiling-light", ceilingPwm};
  DimmableLight night{"bedroom/night-light", nightPwm};
  Hub hub{"comfort", transport, clock, 5000};

  Rig() {
    hub.add(ceiling);
    hub.add(night);
    hub.begin();
  }
};

void setUp() {}
void tearDown() {}

void test_begin_subscribes_command_and_ping() {
  Rig r;
  TEST_ASSERT_EQUAL(3, r.transport.subscriptions.size());
  TEST_ASSERT_EQUAL_STRING("domisen/node/comfort/ping", r.transport.subscriptions[0].c_str());
  TEST_ASSERT_EQUAL_STRING(CEILING_CMD, r.transport.subscriptions[1].c_str());
  TEST_ASSERT_EQUAL_STRING("domisen/bedroom/night-light/cmd", r.transport.subscriptions[2].c_str());
}

void test_light_is_off_at_boot() {
  Rig r;
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.ceilingPwm.last);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.nightPwm.last);
}

void test_connect_publishes_online_and_retained_state() {
  Rig r;
  r.transport.simulateConnect();
  const auto* status = r.transport.last("domisen/node/comfort/status");
  TEST_ASSERT_NOT_NULL(status);
  TEST_ASSERT_EQUAL_STRING("online", status->payload.c_str());
  TEST_ASSERT_TRUE(status->retain);
  const auto* state = r.transport.last(CEILING_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_command_drives_pwm_and_reports() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true,\"level\":50}");
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.2176f, r.ceilingPwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":50}", r.transport.last(CEILING_STATE)->payload.c_str());
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":false}");
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.ceilingPwm.last);
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true}");
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.2176f, r.ceilingPwm.last);
}

static const char* LIVING_FAN_CMD = "domisen/living/fan/cmd";
static const char* LIVING_FAN_STATE = "domisen/living/fan/state";
static const uint32_t kKickMs = 300;

struct SpeedFanRig {
  FakeTransport transport;
  FakeClock clock;
  FakePwm pwm;
  SpeedFan fan{"living/fan", pwm, clock, 0.3f, kKickMs};
  Hub hub{"comfort", transport, clock, 5000};

  SpeedFanRig() {
    pwm.last = 0.9f;
    hub.add(fan);
    hub.begin();
  }
  void settle() {
    clock.advance(kKickMs);
    hub.loop();
  }
};

void test_speed_fan_is_off_at_boot() {
  SpeedFanRig r;
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  r.transport.simulateConnect();
  const auto* state = r.transport.last(LIVING_FAN_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_speed_fan_accepts_on_only_command() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"on\":true}");
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 1.0f, r.pwm.last);
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"on\":false}");
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
}

void test_speed_fan_level_maps_linearly_from_min() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":50}");
  r.settle();
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.65f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":50}", r.transport.last(LIVING_FAN_STATE)->payload.c_str());
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":1}");
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.307f, r.pwm.last);
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":0}");
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
}

void test_speed_fan_kick_starts_from_stopped() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":1}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.clock.advance(kKickMs - 1);
  r.hub.loop();
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.clock.advance(1);
  r.hub.loop();
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.307f, r.pwm.last);
  r.hub.loop();
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.307f, r.pwm.last);
}

void test_speed_fan_kicks_again_after_off() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":10}");
  r.settle();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"on\":false}");
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"on\":true}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.settle();
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.37f, r.pwm.last);
}

void test_speed_fan_level_change_during_kick_moves_target() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":1}");
  r.clock.advance(100);
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":50}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.clock.advance(kKickMs - 100);
  r.hub.loop();
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.65f, r.pwm.last);
}

void test_speed_fan_off_during_kick_stays_off() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":1}");
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"on\":false}");
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  r.settle();
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
}

void test_speed_fan_full_power_needs_no_kick() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":100}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.settle();
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
}

void test_speed_fan_bad_command_errors_and_holds() {
  SpeedFanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":50}");
  r.settle();
  int stateCount = r.transport.count(LIVING_FAN_STATE);
  r.transport.simulateMessage(LIVING_FAN_CMD, "{\"level\":\"nhanh\"}");
  TEST_ASSERT_NOT_NULL(r.transport.last("domisen/living/fan/error"));
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.65f, r.pwm.last);
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(LIVING_FAN_STATE));
}

void test_two_lights_are_independent() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage("domisen/bedroom/night-light/cmd", "{\"on\":true,\"level\":100}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.nightPwm.last);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.ceilingPwm.last);
}

void test_bad_command_errors_without_changing_state() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true,\"level\":50}");
  int stateCount = r.transport.count(CEILING_STATE);
  r.transport.simulateMessage(CEILING_CMD, "rac");
  const auto* err = r.transport.last("domisen/living/ceiling-light/error");
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_FALSE(err->retain);
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.2176f, r.ceilingPwm.last);
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(CEILING_STATE));
}

void test_reconnect_resends_current_state() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true,\"level\":30}");
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":30}", r.transport.last(CEILING_STATE)->payload.c_str());
}

void test_ping_answers_pong() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage("domisen/node/comfort/ping", "xin chao");
  const auto* pong = r.transport.last("domisen/node/comfort/pong");
  TEST_ASSERT_NOT_NULL(pong);
  TEST_ASSERT_EQUAL_STRING("xin chao", pong->payload.c_str());
}

void test_unknown_topic_is_ignored() {
  Rig r;
  r.transport.simulateConnect();
  size_t before = r.transport.published.size();
  r.transport.simulateMessage("domisen/kitchen/gas/cmd", "{\"on\":true}");
  TEST_ASSERT_EQUAL(before, r.transport.published.size());
}

void test_uptime_heartbeat() {
  Rig r;
  r.transport.simulateConnect();
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.transport.count("domisen/node/comfort/uptime"));
  r.clock.advance(5000);
  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("5", r.transport.last("domisen/node/comfort/uptime")->payload.c_str());
  r.clock.advance(2000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count("domisen/node/comfort/uptime"));
  r.clock.advance(3000);
  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("10", r.transport.last("domisen/node/comfort/uptime")->payload.c_str());
}

void test_uptime_survives_clock_wrap() {
  Rig r;
  r.transport.simulateConnect();
  r.clock.set(4294965295u);
  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("4294965", r.transport.last("domisen/node/comfort/uptime")->payload.c_str());
  r.clock.advance(10000);
  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("4294975", r.transport.last("domisen/node/comfort/uptime")->payload.c_str());
}

void test_no_uptime_while_disconnected() {
  Rig r;
  r.transport.simulateConnect();
  r.transport.simulateDisconnect();
  r.clock.advance(6000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.transport.count("domisen/node/comfort/uptime"));
}

static const char* CLIMATE_STATE = "domisen/living/climate/state";

struct ClimateRig {
  FakeTransport transport;
  FakeClock clock;
  FakeClimateSensor sensor;
  ClimateDevice climate{"living/climate", sensor, 10000};
  Hub hub{"comfort", transport, clock, 5000};

  ClimateRig() {
    sensor.next = core::ClimateReading{27.5f, 62.0f};
    hub.add(climate);
    hub.begin();
  }
};

void test_climate_reads_on_connect_and_retains() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.sensor.reads);
  const auto* state = r.transport.last(CLIMATE_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"temp\":27.5,\"humidity\":62}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_climate_reads_every_10s() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  int before = r.transport.count(CLIMATE_STATE);
  r.clock.advance(9999);
  r.hub.loop();
  TEST_ASSERT_EQUAL(before, r.transport.count(CLIMATE_STATE));
  TEST_ASSERT_EQUAL(1, r.sensor.reads);
  r.sensor.next = core::ClimateReading{28.1f, 60.0f};
  r.clock.advance(1);
  r.hub.loop();
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(CLIMATE_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"temp\":28.1,\"humidity\":60}", r.transport.last(CLIMATE_STATE)->payload.c_str());
}

void test_climate_read_error_publishes_null() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  r.sensor.next = std::nullopt;
  r.clock.advance(10000);
  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"temp\":null,\"humidity\":null}", r.transport.last(CLIMATE_STATE)->payload.c_str());
}

void test_climate_does_not_read_offline() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.transport.simulateDisconnect();
  r.clock.advance(30000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.sensor.reads);
}

void test_climate_is_null_before_read() {
  ClimateRig r;
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"temp\":null,\"humidity\":null}", r.transport.last(CLIMATE_STATE)->payload.c_str());
}

void test_climate_resends_last_reading() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL(3, r.transport.count(CLIMATE_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"temp\":27.5,\"humidity\":62}", r.transport.last(CLIMATE_STATE)->payload.c_str());
}

void test_climate_is_read_only() {
  ClimateRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  int stateCount = r.transport.count(CLIMATE_STATE);
  r.transport.simulateMessage("domisen/living/climate/cmd", "{\"on\":true}");
  TEST_ASSERT_NOT_NULL(r.transport.last("domisen/living/climate/error"));
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(CLIMATE_STATE));
}

static const char* FAN_CMD = "domisen/living/fan/cmd";
static const char* FAN_STATE = "domisen/living/fan/state";

struct FanRig {
  FakeTransport transport;
  FakeClock clock;
  FakeDigitalOutput relay;
  SwitchDevice fan{"living/fan", relay};
  Hub hub{"comfort", transport, clock, 5000};

  FanRig() {
    relay.last = true;
    hub.add(fan);
    hub.begin();
  }
};

void test_switch_is_off_at_boot() {
  FanRig r;
  TEST_ASSERT_FALSE(r.relay.last);
  r.transport.simulateConnect();
  const auto* state = r.transport.last(FAN_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_switch_toggles_and_reports() {
  FanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(FAN_CMD, "{\"on\":true}");
  TEST_ASSERT_TRUE(r.relay.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(FAN_STATE)->payload.c_str());
  r.transport.simulateMessage(FAN_CMD, "{\"on\":false}");
  TEST_ASSERT_FALSE(r.relay.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(FAN_STATE)->payload.c_str());
}

void test_switch_bad_command_errors_and_holds() {
  FanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(FAN_CMD, "{\"on\":true}");
  int stateCount = r.transport.count(FAN_STATE);
  r.transport.simulateMessage(FAN_CMD, "{\"level\":50}");
  const auto* err = r.transport.last("domisen/living/fan/error");
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_FALSE(err->retain);
  TEST_ASSERT_TRUE(r.relay.last);
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(FAN_STATE));
}

void test_switch_resends_state_on_reconnect() {
  FanRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(FAN_CMD, "{\"on\":true}");
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(FAN_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.relay.last);
}

static const char* DISPLAY_CMD = "domisen/entrance/display/cmd";
static const char* DISPLAY_STATE = "domisen/entrance/display/state";

struct DisplayRig {
  FakeTransport transport;
  FakeClock clock;
  FakeTextDisplay screen;
  DisplayDevice display{"entrance/display", screen};
  Hub hub{"guard", transport, clock, 5000};

  DisplayRig() {
    hub.add(display);
    hub.begin();
  }
};

static const char* GAS_CMD = "domisen/kitchen/gas/cmd";
static const char* GAS_STATE = "domisen/kitchen/gas/state";

struct SequenceAnalogInput : core::AnalogInput {
  uint16_t read() override {
    const uint16_t v = values[next % values.size()];
    ++next;
    return v;
  }
  std::vector<uint16_t> values;
  size_t next = 0;
};

struct GasRig {
  FakeTransport transport;
  FakeClock clock;
  FakeAnalogInput input;
  GasSensorDevice gas;
  Hub hub{"guard", transport, clock, 5000};

  explicit GasRig(int offRaw = 1800) : gas("kitchen/gas", input, clock, {.onRaw = 2000, .offRaw = offRaw}) {
    hub.add(gas);
    hub.begin();
  }
  void connectAndWarmUp() {
    transport.simulateConnect();
    clock.advance(60000);
    hub.loop();
  }
  void step(uint32_t ms = 1000) {
    clock.advance(ms);
    hub.loop();
  }
};

void test_gas_warming_up_is_null_and_not_read() {
  GasRig r;
  r.transport.simulateConnect();
  r.clock.advance(59999);
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.input.reads);
  const auto* state = r.transport.last(GAS_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":null,\"alarm\":false}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_gas_reads_8_samples_after_warm_up() {
  GasRig r;
  r.input.value = 500;
  r.connectAndWarmUp();
  TEST_ASSERT_EQUAL(8, r.input.reads);
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":500,\"alarm\":false}", r.transport.last(GAS_STATE)->payload.c_str());
}

void test_gas_ppm_raw_is_average_of_8() {
  FakeTransport transport;
  FakeClock clock;
  SequenceAnalogInput input;
  input.values = {0, 100, 200, 300, 400, 500, 600, 700};
  GasSensorDevice gas("kitchen/gas", input, clock, {.onRaw = 2000, .offRaw = 1800});
  Hub hub{"guard", transport, clock, 5000};
  hub.add(gas);
  hub.begin();
  transport.simulateConnect();
  clock.advance(60000);
  hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":350,\"alarm\":false}", transport.last(GAS_STATE)->payload.c_str());
}

void test_gas_alarm_turns_on_at_threshold_and_publishes() {
  GasRig r;
  r.input.value = 500;
  r.connectAndWarmUp();
  const int before = r.transport.count(GAS_STATE);
  r.input.value = 1999;
  r.step();
  TEST_ASSERT_EQUAL(before, r.transport.count(GAS_STATE));
  r.input.value = 2000;
  r.step();
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(GAS_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":2000,\"alarm\":true}", r.transport.last(GAS_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.gas.alarm());
}

void test_gas_alarm_does_not_flicker() {
  GasRig r;
  r.input.value = 2100;
  r.connectAndWarmUp();
  TEST_ASSERT_TRUE(r.gas.alarm());
  r.input.value = 1900;
  r.step();
  TEST_ASSERT_TRUE(r.gas.alarm());
  r.input.value = 1801;
  r.step();
  TEST_ASSERT_TRUE(r.gas.alarm());
  const int before = r.transport.count(GAS_STATE);
  r.input.value = 1799;
  r.step();
  TEST_ASSERT_FALSE(r.gas.alarm());
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(GAS_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":1799,\"alarm\":false}", r.transport.last(GAS_STATE)->payload.c_str());
  r.input.value = 1900;
  r.step();
  TEST_ASSERT_FALSE(r.gas.alarm());
}

void test_gas_samples_every_second_publishes_every_5s() {
  GasRig r;
  r.input.value = 500;
  r.connectAndWarmUp();
  const int reads = r.input.reads;
  const int sent = r.transport.count(GAS_STATE);
  r.step(500);
  TEST_ASSERT_EQUAL(reads, r.input.reads);
  r.step(500);
  TEST_ASSERT_EQUAL(reads + 8, r.input.reads);
  r.step();
  r.step();
  r.step();
  TEST_ASSERT_EQUAL(sent, r.transport.count(GAS_STATE));
  r.input.value = 520;
  r.step();
  TEST_ASSERT_EQUAL(sent + 1, r.transport.count(GAS_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":520,\"alarm\":false}", r.transport.last(GAS_STATE)->payload.c_str());
}

void test_gas_is_read_only() {
  GasRig r;
  r.input.value = 500;
  r.connectAndWarmUp();
  const int stateCount = r.transport.count(GAS_STATE);
  r.transport.simulateMessage(GAS_CMD, "{\"on\":true}");
  const auto* error = r.transport.last("domisen/kitchen/gas/error");
  TEST_ASSERT_NOT_NULL(error);
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"cảm biến chỉ đọc, không nhận lệnh\"}", error->payload.c_str());
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(GAS_STATE));
}

void test_gas_resends_state_on_reconnect() {
  GasRig r;
  r.input.value = 2300;
  r.connectAndWarmUp();
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":2300,\"alarm\":true}", r.transport.last(GAS_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(GAS_STATE)->retain);
}

void test_gas_off_threshold_is_capped_at_on_threshold() {
  GasRig r(2500);
  r.input.value = 2000;
  r.connectAndWarmUp();
  TEST_ASSERT_TRUE(r.gas.alarm());
  r.input.value = 1999;
  r.step();
  TEST_ASSERT_FALSE(r.gas.alarm());
}

static const char* BUZZER_CMD = "domisen/house/alarm/cmd";
static const char* BUZZER_STATE = "domisen/house/alarm/state";
static const char* FAN_HOOD_CMD = "domisen/kitchen/exhaust-fan/cmd";
static const char* FAN_HOOD_STATE = "domisen/kitchen/exhaust-fan/state";
static const char* FAN_HOOD_ERROR = "domisen/kitchen/exhaust-fan/error";

void test_switch_set_on_from_board_publishes_once() {
  FakeDigitalOutput out;
  SwitchDevice device("house/alarm", out);
  device.begin();
  TEST_ASSERT_FALSE(device.tick(0));
  device.setOn(true);
  TEST_ASSERT_TRUE(out.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", device.stateJson().c_str());
  TEST_ASSERT_TRUE(device.tick(1));
  TEST_ASSERT_FALSE(device.tick(2));
  device.setOn(true);
  TEST_ASSERT_FALSE(device.tick(3));
}

void test_switch_lock_refuses_off_until_unlocked() {
  FakeDigitalOutput out;
  SwitchDevice device("kitchen/exhaust-fan", out);
  device.begin();
  device.setOn(true);
  device.lockOn("đang có gas");
  std::string error;
  TEST_ASSERT_FALSE(device.onCommand("{\"on\":false}", error));
  TEST_ASSERT_EQUAL_STRING("đang có gas", error.c_str());
  TEST_ASSERT_TRUE(out.last);
  TEST_ASSERT_TRUE(device.onCommand("{\"on\":true}", error));
  device.unlock();
  TEST_ASSERT_TRUE(device.onCommand("{\"on\":false}", error));
  TEST_ASSERT_FALSE(out.last);
}

struct GasSafetyRig {
  FakeTransport transport;
  FakeClock clock;
  FakeAnalogInput input;
  FakeDigitalOutput buzzerOut;
  FakeDigitalOutput fanOut;
  SwitchDevice buzzer;
  SwitchDevice fan;
  GasSensorDevice gas;
  GasSafety safety;
  Hub hub{"guard", transport, clock, 5000};

  GasSafetyRig()
      : buzzer("house/alarm", buzzerOut),
        fan("kitchen/exhaust-fan", fanOut),
        gas("kitchen/gas", input, clock, {.onRaw = 2000, .offRaw = 1800}),
        safety(gas, buzzer, fan) {
    hub.add(buzzer);
    hub.add(fan);
    hub.add(gas);
    hub.begin();
    safety.begin();
  }
  void warmUpAndStep(uint16_t value) {
    input.value = value;
    clock.advance(60000);
    hub.loop();
    hub.loop();
  }
  void step(uint16_t value, uint32_t ms = 1000) {
    input.value = value;
    clock.advance(ms);
    hub.loop();
    hub.loop();
  }
};

void test_gas_safety_turns_on_buzzer_and_exhaust_fan() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.warmUpAndStep(2500);
  TEST_ASSERT_TRUE(r.gas.alarm());
  TEST_ASSERT_TRUE(r.buzzerOut.last);
  TEST_ASSERT_TRUE(r.fanOut.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(BUZZER_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(BUZZER_STATE)->retain);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(FAN_HOOD_STATE)->payload.c_str());
}

void test_gas_safety_clears_both_and_unlocks() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.warmUpAndStep(2500);
  r.step(1900);
  TEST_ASSERT_TRUE(r.fanOut.last);
  r.step(1799);
  TEST_ASSERT_FALSE(r.gas.alarm());
  TEST_ASSERT_FALSE(r.buzzerOut.last);
  TEST_ASSERT_FALSE(r.fanOut.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(BUZZER_STATE)->payload.c_str());
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(FAN_HOOD_STATE)->payload.c_str());
  r.transport.simulateMessage(FAN_HOOD_CMD, "{\"on\":true}");
  r.transport.simulateMessage(FAN_HOOD_CMD, "{\"on\":false}");
  TEST_ASSERT_FALSE(r.fanOut.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(FAN_HOOD_STATE)->payload.c_str());
}

void test_gas_safety_refuses_fan_off_during_alarm() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.warmUpAndStep(2500);
  const int stateCount = r.transport.count(FAN_HOOD_STATE);
  r.transport.simulateMessage(FAN_HOOD_CMD, "{\"on\":false}");
  TEST_ASSERT_TRUE(r.fanOut.last);
  const auto* error = r.transport.last(FAN_HOOD_ERROR);
  TEST_ASSERT_NOT_NULL(error);
  TEST_ASSERT_FALSE(error->retain);
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"đang có gas, không tắt quạt hút được\"}", error->payload.c_str());
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(FAN_HOOD_STATE));
  r.transport.simulateMessage(FAN_HOOD_CMD, "{\"on\":true}");
  TEST_ASSERT_TRUE(r.fanOut.last);
}

void test_gas_safety_silenced_buzzer_stays_silent_until_next_alarm() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.warmUpAndStep(2500);
  TEST_ASSERT_TRUE(r.buzzerOut.last);
  r.transport.simulateMessage(BUZZER_CMD, "{\"on\":false}");
  TEST_ASSERT_FALSE(r.buzzerOut.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(BUZZER_STATE)->payload.c_str());
  r.step(2600);
  r.step(2700);
  TEST_ASSERT_TRUE(r.gas.alarm());
  TEST_ASSERT_FALSE(r.buzzerOut.last);
  TEST_ASSERT_TRUE(r.fanOut.last);
  r.step(100);
  TEST_ASSERT_FALSE(r.gas.alarm());
  TEST_ASSERT_FALSE(r.fanOut.last);
  r.step(2500);
  TEST_ASSERT_TRUE(r.gas.alarm());
  TEST_ASSERT_TRUE(r.buzzerOut.last);
  TEST_ASSERT_TRUE(r.fanOut.last);
}

void test_gas_safety_works_offline_and_reports_on_reconnect() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.transport.simulateDisconnect();
  const int publishedBefore = static_cast<int>(r.transport.published.size());
  r.warmUpAndStep(2500);
  TEST_ASSERT_TRUE(r.input.reads > 0);
  TEST_ASSERT_TRUE(r.gas.alarm());
  TEST_ASSERT_TRUE(r.buzzerOut.last);
  TEST_ASSERT_TRUE(r.fanOut.last);
  TEST_ASSERT_EQUAL(publishedBefore, static_cast<int>(r.transport.published.size()));
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(BUZZER_STATE)->payload.c_str());
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(FAN_HOOD_STATE)->payload.c_str());
  TEST_ASSERT_EQUAL_STRING("{\"ppm_raw\":2500,\"alarm\":true}", r.transport.last(GAS_STATE)->payload.c_str());
}

void test_only_safety_devices_run_offline() {
  GasSafetyRig r;
  r.transport.simulateConnect();
  r.transport.simulateDisconnect();
  r.input.value = 100;
  r.clock.advance(60000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(8, r.input.reads);
}

static const char* RAIN_STATE = "domisen/balcony/rain/state";

struct RainRig {
  FakeTransport transport;
  FakeClock clock;
  FakeAnalogInput input;
  RainSensorDevice sensor;
  Hub hub{"comfort", transport, clock, 5000};

  RainRig() : sensor("balcony/rain", input, {.wetBelowRaw = 2500, .dryAtOrAboveRaw = 3000}) {
    hub.add(sensor);
    hub.begin();
  }
  void connectAndRead(uint16_t value) {
    input.value = value;
    transport.simulateConnect();
    hub.loop();
  }
  void step(uint16_t value, uint32_t ms = 250) {
    input.value = value;
    clock.advance(ms);
    hub.loop();
  }
};

void test_rain_is_null_before_read() {
  RainRig r;
  r.transport.simulateConnect();
  const auto* state = r.transport.last(RAIN_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":null,\"raining\":null}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_rain_reads_dry_on_connect() {
  RainRig r;
  r.connectAndRead(3900);
  TEST_ASSERT_EQUAL(8, r.input.reads);
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":3900,\"raining\":false}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_reports_wet_at_boot() {
  RainRig r;
  r.connectAndRead(1500);
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":1500,\"raining\":true}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_needs_1s_of_wet() {
  RainRig r;
  r.connectAndRead(3900);
  const int before = r.transport.count(RAIN_STATE);
  for (int index = 0; index < 4; ++index) r.step(1500);
  TEST_ASSERT_EQUAL(before, r.transport.count(RAIN_STATE));
  r.step(1500);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(RAIN_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":1500,\"raining\":true}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_ignores_short_noise() {
  RainRig r;
  r.connectAndRead(3900);
  const int before = r.transport.count(RAIN_STATE);
  r.step(1500);
  r.step(3900);
  r.step(3900);
  r.step(3900);
  r.step(3900);
  r.step(3900);
  TEST_ASSERT_EQUAL(before, r.transport.count(RAIN_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":3900,\"raining\":false}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_holds_between_thresholds_and_clears_when_dry() {
  RainRig r;
  r.connectAndRead(1500);
  for (int index = 0; index < 8; ++index) r.step(2800);
  r.step(2800, 10000);
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":2800,\"raining\":true}", r.transport.last(RAIN_STATE)->payload.c_str());
  for (int index = 0; index < 5; ++index) r.step(3000);
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":3000,\"raining\":false}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_publishes_periodically() {
  RainRig r;
  r.connectAndRead(3900);
  const int before = r.transport.count(RAIN_STATE);
  r.step(3900, 9000);
  TEST_ASSERT_EQUAL(before, r.transport.count(RAIN_STATE));
  r.step(3800, 1000);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(RAIN_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"rain_raw\":3800,\"raining\":false}", r.transport.last(RAIN_STATE)->payload.c_str());
}

void test_rain_accepts_no_command() {
  RainRig r;
  std::string error;
  TEST_ASSERT_FALSE(r.sensor.onCommand("{}", error));
  TEST_ASSERT_FALSE(error.empty());
}

static const char* LIGHT_SENSOR_CMD = "domisen/living/light-sensor/cmd";
static const char* LIGHT_SENSOR_STATE = "domisen/living/light-sensor/state";

struct LightSensorRig {
  FakeTransport transport;
  FakeClock clock;
  FakeAnalogInput input;
  LightSensorDevice sensor;
  Hub hub{"comfort", transport, clock, 5000};

  explicit LightSensorRig(bool aoFallsWhenBright = false, int brightAtOrAbove = 1200)
      : sensor("living/light-sensor", input,
               {.darkBelowRaw = 800, .brightAtOrAboveRaw = brightAtOrAbove, .aoFallsWhenBright = aoFallsWhenBright}) {
    hub.add(sensor);
    hub.begin();
  }
  void connectAndRead(uint16_t value) {
    input.value = value;
    transport.simulateConnect();
    hub.loop();
  }
  void step(uint16_t value, uint32_t ms = 1000) {
    input.value = value;
    clock.advance(ms);
    hub.loop();
  }
};

void test_light_sensor_is_null_before_read() {
  LightSensorRig r;
  r.transport.simulateConnect();
  const auto* state = r.transport.last(LIGHT_SENSOR_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":null,\"dark\":false}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_light_sensor_reads_8_samples_on_connect() {
  LightSensorRig r;
  r.connectAndRead(2310);
  TEST_ASSERT_EQUAL(8, r.input.reads);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":2310,\"dark\":false}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

void test_light_sensor_raw_is_average_of_8() {
  FakeTransport transport;
  FakeClock clock;
  SequenceAnalogInput input;
  input.values = {0, 100, 200, 300, 400, 500, 600, 700};
  LightSensorDevice sensor("living/light-sensor", input, {.darkBelowRaw = 100, .brightAtOrAboveRaw = 200});
  Hub hub{"comfort", transport, clock, 5000};
  hub.add(sensor);
  hub.begin();
  transport.simulateConnect();
  hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":350,\"dark\":false}", transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

void test_light_sensor_inverts_when_ao_falls_in_light() {
  LightSensorRig r(true);
  r.connectAndRead(1000);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":3095,\"dark\":false}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
  r.step(4000);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":95,\"dark\":true}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

void test_light_sensor_dark_turns_on_at_threshold() {
  LightSensorRig r;
  r.connectAndRead(2000);
  const int before = r.transport.count(LIGHT_SENSOR_STATE);
  r.step(800);
  TEST_ASSERT_EQUAL(before, r.transport.count(LIGHT_SENSOR_STATE));
  r.step(799);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(LIGHT_SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":799,\"dark\":true}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

void test_light_sensor_dark_does_not_flicker() {
  LightSensorRig r;
  r.connectAndRead(500);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":500,\"dark\":true}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
  const int before = r.transport.count(LIGHT_SENSOR_STATE);
  r.step(1100);
  TEST_ASSERT_EQUAL(before, r.transport.count(LIGHT_SENSOR_STATE));
  r.step(1199);
  TEST_ASSERT_EQUAL(before, r.transport.count(LIGHT_SENSOR_STATE));
  r.step(1200);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(LIGHT_SENSOR_STATE));
}

void test_light_sensor_dark_clears_at_bright_and_holds() {
  LightSensorRig r;
  r.connectAndRead(500);
  const int before = r.transport.count(LIGHT_SENSOR_STATE);
  r.step(1200);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(LIGHT_SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":1200,\"dark\":false}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
  r.step(1000);
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(LIGHT_SENSOR_STATE));
}

void test_light_sensor_samples_every_second_publishes_every_10s() {
  LightSensorRig r;
  r.connectAndRead(2000);
  const int reads = r.input.reads;
  const int sent = r.transport.count(LIGHT_SENSOR_STATE);
  r.step(2000, 500);
  TEST_ASSERT_EQUAL(reads, r.input.reads);
  r.step(2000, 500);
  TEST_ASSERT_EQUAL(reads + 8, r.input.reads);
  for (int i = 0; i < 8; ++i) r.step(2000);
  TEST_ASSERT_EQUAL(sent, r.transport.count(LIGHT_SENSOR_STATE));
  r.step(2050);
  TEST_ASSERT_EQUAL(sent + 1, r.transport.count(LIGHT_SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":2050,\"dark\":false}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

void test_light_sensor_is_read_only() {
  LightSensorRig r;
  r.connectAndRead(2000);
  const int stateCount = r.transport.count(LIGHT_SENSOR_STATE);
  r.transport.simulateMessage(LIGHT_SENSOR_CMD, "{\"on\":true}");
  const auto* error = r.transport.last("domisen/living/light-sensor/error");
  TEST_ASSERT_NOT_NULL(error);
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"cảm biến chỉ đọc, không nhận lệnh\"}", error->payload.c_str());
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(LIGHT_SENSOR_STATE));
}

void test_light_sensor_resends_state_on_reconnect() {
  LightSensorRig r;
  r.connectAndRead(500);
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":500,\"dark\":true}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(LIGHT_SENSOR_STATE)->retain);
}

void test_light_sensor_does_not_sample_offline() {
  LightSensorRig r;
  r.transport.simulateConnect();
  r.transport.simulateDisconnect();
  r.input.value = 2000;
  r.clock.advance(30000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.input.reads);
}

void test_light_sensor_bright_threshold_is_raised_to_dark() {
  LightSensorRig r(false, 500);
  r.connectAndRead(700);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":700,\"dark\":true}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
  r.step(800);
  TEST_ASSERT_EQUAL_STRING("{\"light_raw\":800,\"dark\":false}", r.transport.last(LIGHT_SENSOR_STATE)->payload.c_str());
}

static const char* SENSOR_CMD = "domisen/balcony/rain/cmd";
static const char* SENSOR_STATE = "domisen/balcony/rain/state";

struct BinarySensorRig {
  FakeTransport transport;
  FakeClock clock;
  FakeDigitalInput input;
  BinarySensorDevice sensor{"balcony/rain", "raining", input, false};
  Hub hub{"comfort", transport, clock, 5000};

  BinarySensorRig() {
    hub.add(sensor);
    hub.begin();
  }
};

void test_oled_starts_blank_and_retains_state() {
  DisplayRig r;
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"\"}", r.display.stateJson().c_str());
  TEST_ASSERT_EQUAL(0, r.screen.last.size());
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"\"}", r.transport.last(DISPLAY_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(DISPLAY_STATE)->retain);
}

void test_oled_shows_one_and_four_lines_of_16() {
  DisplayRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DISPLAY_CMD, "{\"text\":\"Xin chao\"}");
  TEST_ASSERT_EQUAL(1, r.screen.last.size());
  TEST_ASSERT_EQUAL_STRING("Xin chao", r.screen.last[0].c_str());
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"Xin chao\"}", r.transport.last(DISPLAY_STATE)->payload.c_str());

  r.transport.simulateMessage(DISPLAY_CMD,
                              "{\"text\":\"1234567890123456\\nDong 2\\nDong 3\\nDong 4\"}");
  TEST_ASSERT_EQUAL(4, r.screen.last.size());
  TEST_ASSERT_EQUAL(16, r.screen.last[0].size());
  TEST_ASSERT_EQUAL_STRING("Dong 4", r.screen.last[3].c_str());
}

void test_oled_bad_command_keeps_screen() {
  DisplayRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DISPLAY_CMD, "{\"text\":\"Xin chao\"}");
  const auto oldLines = r.screen.last;
  const std::string oldState = r.display.stateJson();
  const size_t oldHistory = r.screen.history.size();

  const struct {
    const char* command;
    const char* error;
  } badCommands[] = {
      {"{\"text\":\"1\\n2\\n3\\n4\\n5\"}", "{\"error\":\"text vượt quá 4 dòng\"}"},
      {"{\"text\":\"12345678901234567\"}", "{\"error\":\"mỗi dòng tối đa 16 ký tự\"}"},
      {"{\"text\":\"Xin ch\\u00f1o\"}", "{\"error\":\"text chỉ nhận ASCII in được và chữ cái tiếng Việt (UTF-8 dựng sẵn)\"}"},
      {"{}", "{\"error\":\"text phải là chuỗi\"}"},
  };
  for (const auto& bad : badCommands) {
    r.transport.simulateMessage(DISPLAY_CMD, bad.command);
    const auto* error = r.transport.last("domisen/entrance/display/error");
    TEST_ASSERT_NOT_NULL(error);
    TEST_ASSERT_FALSE(error->retain);
    TEST_ASSERT_EQUAL_STRING(bad.error, error->payload.c_str());
  }
  TEST_ASSERT_EQUAL(oldHistory, r.screen.history.size());
  TEST_ASSERT_EQUAL_STRING(oldState.c_str(), r.display.stateJson().c_str());
  TEST_ASSERT_EQUAL(oldLines.size(), r.screen.last.size());
  TEST_ASSERT_EQUAL_STRING("Xin chao", r.screen.last[0].c_str());
}

void test_oled_shows_vietnamese_and_reports_it() {
  DisplayRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DISPLAY_CMD, "{\"text\":\"Đèn phòng khách\\nBật\"}");
  TEST_ASSERT_EQUAL(2, r.screen.last.size());
  TEST_ASSERT_EQUAL_STRING("Đèn phòng khách", r.screen.last[0].c_str());
  TEST_ASSERT_EQUAL_STRING("Bật", r.screen.last[1].c_str());
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"Đèn phòng khách\\nBật\"}", r.transport.last(DISPLAY_STATE)->payload.c_str());
  r.transport.simulateMessage(DISPLAY_CMD, "{\"text\":\"Xin ch\\u00e0o\"}");
  TEST_ASSERT_EQUAL_STRING("Xin chào", r.screen.last[0].c_str());
}

void test_oled_resends_state_on_reconnect() {
  DisplayRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DISPLAY_CMD, "{\"text\":\"Dong 1\\nDong 2\"}");
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"text\":\"Dong 1\\nDong 2\"}",
                           r.transport.last(DISPLAY_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(DISPLAY_STATE)->retain);
}

void test_binary_sensor_is_null_then_accepts_first_read() {
  BinarySensorRig r;
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"raining\":null}", r.transport.last(SENSOR_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(SENSOR_STATE)->retain);

  r.hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", r.transport.last(SENSOR_STATE)->payload.c_str());
  TEST_ASSERT_EQUAL(2, r.transport.count(SENSOR_STATE));
}

void test_binary_sensor_accepts_stable_value_after_50ms() {
  BinarySensorRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  int before = r.transport.count(SENSOR_STATE);

  r.input.value = true;
  r.hub.loop();
  r.clock.advance(49);
  r.hub.loop();
  TEST_ASSERT_EQUAL(before, r.transport.count(SENSOR_STATE));

  r.clock.advance(1);
  r.hub.loop();
  TEST_ASSERT_EQUAL(before + 1, r.transport.count(SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":true}", r.transport.last(SENSOR_STATE)->payload.c_str());
}

void test_binary_sensor_ignores_noise_under_50ms() {
  BinarySensorRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  int before = r.transport.count(SENSOR_STATE);

  r.input.value = true;
  r.hub.loop();
  r.clock.advance(20);
  r.input.value = false;
  r.hub.loop();
  r.clock.advance(50);
  r.hub.loop();
  TEST_ASSERT_EQUAL(before, r.transport.count(SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", r.transport.last(SENSOR_STATE)->payload.c_str());
}

void test_binary_sensor_active_low_inverts() {
  FakeDigitalInput input;
  input.value = false;
  BinarySensorDevice rain("balcony/rain", "raining", input, true);
  TEST_ASSERT_TRUE(rain.tick(0));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":true}", rain.stateJson().c_str());
}

void test_binary_sensor_debounces_1s() {
  FakeDigitalInput input;
  input.value = true;
  BinarySensorDevice rain("balcony/rain", "raining", input, true, 1000);
  TEST_ASSERT_TRUE(rain.tick(0));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", rain.stateJson().c_str());

  input.value = false;
  TEST_ASSERT_FALSE(rain.tick(10));
  input.value = true;
  TEST_ASSERT_FALSE(rain.tick(500));
  input.value = false;
  TEST_ASSERT_FALSE(rain.tick(600));
  TEST_ASSERT_FALSE(rain.tick(1599));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", rain.stateJson().c_str());
  TEST_ASSERT_TRUE(rain.tick(1600));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":true}", rain.stateJson().c_str());
}

static const char* WINDOW_STATE = "domisen/bedroom/window/state";

void test_window_contact_high_is_open() {
  FakeTransport transport;
  FakeClock clock;
  FakeDigitalInput input;
  BinarySensorDevice window("bedroom/window", "open", input, false);
  Hub hub{"guard", transport, clock, 5000};
  hub.add(window);
  hub.begin();
  TEST_ASSERT_EQUAL_STRING("{\"open\":null}", window.stateJson().c_str());
  input.value = true;
  transport.simulateConnect();
  hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"open\":true}", transport.last(WINDOW_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(transport.last(WINDOW_STATE)->retain);
  input.value = false;
  hub.loop();
  clock.advance(49);
  hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"open\":true}", transport.last(WINDOW_STATE)->payload.c_str());
  clock.advance(1);
  hub.loop();
  TEST_ASSERT_EQUAL_STRING("{\"open\":false}", transport.last(WINDOW_STATE)->payload.c_str());
}

static const char* WALL_BUTTON_STATE = "domisen/living/wall-button/state";

struct TouchRig {
  FakeTransport transport;
  FakeClock clock;
  FakeDigitalInput input;
  FakePwm pwm;
  DimmableLight ceiling{"living/ceiling-light", pwm};
  BinarySensorDevice wallButton{"living/wall-button", "pressed", input, false};
  TouchToggle toggle{wallButton, ceiling};
  Hub hub{"comfort", transport, clock, 5000};

  explicit TouchRig(bool firstReadWhileTouched = false) {
    hub.add(ceiling);
    hub.add(wallButton);
    hub.begin();
    toggle.begin();
    input.value = firstReadWhileTouched;
    hub.loop();
  }
  void setTouch(bool touched) {
    input.value = touched;
    hub.loop();
    clock.advance(50);
    hub.loop();
    hub.loop();
  }
  void hold(uint32_t ms) {
    for (uint32_t t = 0; t < ms; t += 100) {
      clock.advance(100);
      hub.loop();
    }
  }
};

void test_touch_turns_light_on() {
  TouchRig r;
  r.transport.simulateConnect();
  r.setTouch(true);
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":100}", r.transport.last(CEILING_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(CEILING_STATE)->retain);
  TEST_ASSERT_EQUAL_STRING("{\"pressed\":true}", r.transport.last(WALL_BUTTON_STATE)->payload.c_str());
}

void test_touch_turns_light_off_and_keeps_level() {
  TouchRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true,\"level\":40}");
  r.setTouch(true);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":40}", r.transport.last(CEILING_STATE)->payload.c_str());
  r.setTouch(false);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":40}", r.transport.last(CEILING_STATE)->payload.c_str());
  r.setTouch(true);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":40}", r.transport.last(CEILING_STATE)->payload.c_str());
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.1332f, r.pwm.last);
}

void test_touch_hold_does_not_repeat() {
  TouchRig r;
  r.transport.simulateConnect();
  r.setTouch(true);
  const int sent = r.transport.count(CEILING_STATE);
  r.hold(5000);
  TEST_ASSERT_EQUAL(sent, r.transport.count(CEILING_STATE));
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
}

void test_touch_ignores_noise() {
  TouchRig r;
  r.transport.simulateConnect();
  r.input.value = true;
  r.hub.loop();
  r.clock.advance(49);
  r.input.value = false;
  r.hub.loop();
  r.clock.advance(100);
  r.hub.loop();
  r.hub.loop();
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", r.ceiling.stateJson().c_str());
}

void test_touch_ignores_first_read() {
  TouchRig r(true);
  r.transport.simulateConnect();
  r.hold(1000);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", r.ceiling.stateJson().c_str());
  r.setTouch(false);
  r.setTouch(true);
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
}

void test_touch_works_offline_and_reports_once() {
  TouchRig r;
  r.setTouch(true);
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  TEST_ASSERT_EQUAL(0, r.transport.count(CEILING_STATE));
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL(1, r.transport.count(CEILING_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"on\":true,\"level\":100}", r.transport.last(CEILING_STATE)->payload.c_str());
  r.hub.loop();
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count(CEILING_STATE));
}

void test_touch_and_commands_keep_state_accurate() {
  TouchRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true}");
  r.setTouch(true);
  r.setTouch(false);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", r.transport.last(CEILING_STATE)->payload.c_str());
  r.transport.simulateMessage(CEILING_CMD, "{\"on\":true}");
  TEST_ASSERT_EQUAL_FLOAT(1.0f, r.pwm.last);
  r.setTouch(true);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false,\"level\":100}", r.transport.last(CEILING_STATE)->payload.c_str());
}

void test_binary_sensor_is_read_only() {
  BinarySensorRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  int before = r.transport.count(SENSOR_STATE);

  r.transport.simulateMessage(SENSOR_CMD, "{\"on\":true}");
  const auto* error = r.transport.last("domisen/balcony/rain/error");
  TEST_ASSERT_NOT_NULL(error);
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"cảm biến chỉ đọc, không nhận lệnh\"}", error->payload.c_str());
  TEST_ASSERT_FALSE(error->retain);
  TEST_ASSERT_EQUAL(before, r.transport.count(SENSOR_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"raining\":false}", r.sensor.stateJson().c_str());
}

void test_binary_sensor_resends_state_on_reconnect() {
  BinarySensorRig r;
  r.transport.simulateConnect();
  r.hub.loop();
  r.input.value = true;
  r.hub.loop();
  r.clock.advance(50);
  r.hub.loop();
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"raining\":true}", r.transport.last(SENSOR_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(SENSOR_STATE)->retain);
}

static const char* DOOR_CMD = "domisen/entrance/door/cmd";
static const char* DOOR_STATE = "domisen/entrance/door/state";
static const char* DOOR_ERROR = "domisen/entrance/door/error";
static const char* DOOR_ERROR_TEXT = "{\"error\":\"position phải là một trong: closed, open\"}";

struct DoorRig {
  FakeTransport transport;
  FakeClock clock;
  FakePwm pwm;
  PositionDevice door{"entrance/door", pwm, {{"closed", 0.0f}, {"open", 90.0f}}};
  Hub hub{"guard", transport, clock, 5000};

  DoorRig() {
    hub.add(door);
    hub.begin();
  }
};

void test_empty_position_list_does_nothing_and_errors() {
  FakeTransport transport;
  FakeClock clock;
  FakePwm pwm;
  PositionDevice empty{"entrance/door", pwm, {}};
  Hub hub{"guard", transport, clock, 5000};
  hub.add(empty);
  hub.begin();
  transport.simulateConnect();
  transport.simulateMessage("domisen/entrance/door/cmd", "{\"position\":\"open\"}");
  TEST_ASSERT_NOT_NULL(transport.last(DOOR_ERROR));
  TEST_ASSERT_EQUAL_STRING("{}", transport.last(DOOR_STATE)->payload.c_str());
}

void test_door_starts_at_first_position() {
  DoorRig r;
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.025f, r.pwm.last);
  r.transport.simulateConnect();
  const auto* state = r.transport.last(DOOR_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"closed\"}", state->payload.c_str());
  TEST_ASSERT_TRUE(state->retain);
}

void test_door_valid_command_moves_and_reports() {
  DoorRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DOOR_CMD, "{\"position\":\"open\"}");
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.0725f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"open\"}", r.transport.last(DOOR_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(DOOR_STATE)->retain);
  r.transport.simulateMessage(DOOR_CMD, "{\"position\":\"closed\"}");
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.025f, r.pwm.last);
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"closed\"}", r.transport.last(DOOR_STATE)->payload.c_str());
}

void test_door_bad_command_errors_and_holds() {
  DoorRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DOOR_CMD, "{\"position\":\"open\"}");
  int stateCount = r.transport.count(DOOR_STATE);
  size_t moves = r.pwm.history.size();
  r.transport.simulateMessage(DOOR_CMD, "{\"position\":\"middle\"}");
  const auto* err = r.transport.last(DOOR_ERROR);
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_FALSE(err->retain);
  TEST_ASSERT_EQUAL_STRING(DOOR_ERROR_TEXT, err->payload.c_str());
  TEST_ASSERT_FLOAT_WITHIN(0.00001f, 0.0725f, r.pwm.last);
  TEST_ASSERT_EQUAL(moves, r.pwm.history.size());
  TEST_ASSERT_EQUAL(stateCount, r.transport.count(DOOR_STATE));
}

void test_door_resends_state_on_reconnect() {
  DoorRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(DOOR_CMD, "{\"position\":\"open\"}");
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"position\":\"open\"}", r.transport.last(DOOR_STATE)->payload.c_str());
}

static const char* CARD_CMD = "domisen/entrance/card-reader/cmd";
static const char* CARD_STATE = "domisen/entrance/card-reader/state";
static const char* CARD_ERROR = "domisen/entrance/card-reader/error";

struct CardRig {
  FakeTransport transport;
  FakeClock clock;
  FakeCardReader reader;
  CardReaderDevice card{"entrance/card-reader", reader};
  Hub hub{"guard", transport, clock, 5000};

  CardRig() {
    hub.add(card);
    hub.begin();
    transport.simulateConnect();
  }
};

void test_card_event_is_not_retained() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  const auto* state = r.transport.last(CARD_STATE);
  TEST_ASSERT_NOT_NULL(state);
  TEST_ASSERT_EQUAL_STRING("{\"uid\":\"A3F2197C\"}", state->payload.c_str());
  TEST_ASSERT_FALSE(state->retain);
}

void test_card_sends_no_state_on_connect() {
  CardRig r;
  TEST_ASSERT_EQUAL(0, r.transport.count(CARD_STATE));
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count(CARD_STATE));
}

void test_card_does_not_resend_uid_on_reconnect() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  r.transport.simulateDisconnect();
  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL(1, r.transport.count(CARD_STATE));
}

void test_held_card_does_not_repeat_within_2s() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  for (int i = 0; i < 3; i++) {
    r.clock.advance(500);
    r.reader.push("A3F2197C");
    r.hub.loop();
  }
  r.clock.advance(499);
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count(CARD_STATE));
}

void test_held_card_repeats_after_2s() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  r.clock.advance(1999);
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count(CARD_STATE));
  r.clock.advance(1);
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(2, r.transport.count(CARD_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"uid\":\"A3F2197C\"}", r.transport.last(CARD_STATE)->payload.c_str());
}

void test_different_card_is_sent_at_once() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  r.clock.advance(10);
  r.reader.push("04B1C2D3E4F5A6");
  r.hub.loop();
  TEST_ASSERT_EQUAL(2, r.transport.count(CARD_STATE));
  TEST_ASSERT_EQUAL_STRING("{\"uid\":\"04B1C2D3E4F5A6\"}", r.transport.last(CARD_STATE)->payload.c_str());
}

void test_card_removed_and_returned_is_sent() {
  CardRig r;
  r.reader.push("A3F2197C");
  r.hub.loop();
  r.clock.advance(100);
  r.reader.pushEmpty();
  r.hub.loop();
  TEST_ASSERT_EQUAL(1, r.transport.count(CARD_STATE));
  r.clock.advance(100);
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(2, r.transport.count(CARD_STATE));
}

void test_no_card_sends_nothing() {
  CardRig r;
  r.reader.pushEmpty();
  r.hub.loop();
  r.clock.advance(5000);
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.transport.count(CARD_STATE));
}

void test_card_is_not_read_offline() {
  CardRig r;
  r.transport.simulateDisconnect();
  r.reader.push("A3F2197C");
  r.hub.loop();
  TEST_ASSERT_EQUAL(0, r.reader.polls);
}

void test_card_reader_is_read_only() {
  CardRig r;
  r.transport.simulateMessage(CARD_CMD, "{\"on\":true}");
  const auto* err = r.transport.last(CARD_ERROR);
  TEST_ASSERT_NOT_NULL(err);
  TEST_ASSERT_FALSE(err->retain);
  TEST_ASSERT_EQUAL_STRING("{\"error\":\"đầu đọc thẻ chỉ đọc, không nhận lệnh\"}", err->payload.c_str());
  TEST_ASSERT_EQUAL(0, r.transport.count(CARD_STATE));
}

void test_card_reader_does_not_affect_other_devices() {
  FakeTransport transport;
  FakeClock clock;
  FakePwm pwm;
  FakeDigitalOutput relay;
  FakeClimateSensor sensor;
  FakeCardReader reader;
  sensor.next = core::ClimateReading{27.5f, 62.0f};
  DimmableLight light{"living/ceiling-light", pwm};
  SwitchDevice fan{"living/fan", relay};
  ClimateDevice climate{"living/climate", sensor, 10000};
  CardReaderDevice card{"entrance/card-reader", reader};
  Hub hub{"guard", transport, clock, 5000};
  hub.add(light);
  hub.add(fan);
  hub.add(climate);
  hub.add(card);
  hub.begin();
  transport.simulateConnect();
  hub.loop();
  transport.simulateMessage(FAN_CMD, "{\"on\":true}");
  transport.published.clear();
  transport.simulateDisconnect();
  transport.simulateConnect();
  TEST_ASSERT_EQUAL(1, transport.count(CEILING_STATE));
  TEST_ASSERT_TRUE(transport.last(CEILING_STATE)->retain);
  TEST_ASSERT_EQUAL(1, transport.count(FAN_STATE));
  TEST_ASSERT_TRUE(transport.last(FAN_STATE)->retain);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", transport.last(FAN_STATE)->payload.c_str());
  TEST_ASSERT_EQUAL(1, transport.count(CLIMATE_STATE));
  TEST_ASSERT_TRUE(transport.last(CLIMATE_STATE)->retain);
  TEST_ASSERT_EQUAL(0, transport.count(CARD_STATE));
}

static const char* ALARM_CMD = "domisen/house/alarm/cmd";
static const char* ALARM_STATE = "domisen/house/alarm/state";
static const char* EXHAUST_FAN_CMD = "domisen/kitchen/exhaust-fan/cmd";
static const char* EXHAUST_FAN_STATE = "domisen/kitchen/exhaust-fan/state";

struct GuardSwitchRig {
  FakeTransport transport;
  FakeClock clock;
  FakeDigitalOutput alarmOutput;
  FakeDigitalOutput exhaustFanRelay;
  SwitchDevice alarm{"house/alarm", alarmOutput};
  SwitchDevice exhaustFan{"kitchen/exhaust-fan", exhaustFanRelay};
  Hub hub{"guard", transport, clock, 5000};

  GuardSwitchRig() {
    alarmOutput.last = true;
    exhaustFanRelay.last = true;
    hub.add(alarm);
    hub.add(exhaustFan);
    hub.begin();
  }
};

void test_guard_outputs_subscribe_and_start_off() {
  GuardSwitchRig r;
  TEST_ASSERT_EQUAL(3, r.transport.subscriptions.size());
  TEST_ASSERT_EQUAL_STRING("domisen/node/guard/ping", r.transport.subscriptions[0].c_str());
  TEST_ASSERT_EQUAL_STRING(ALARM_CMD, r.transport.subscriptions[1].c_str());
  TEST_ASSERT_EQUAL_STRING(EXHAUST_FAN_CMD, r.transport.subscriptions[2].c_str());
  TEST_ASSERT_FALSE(r.alarmOutput.last);
  TEST_ASSERT_FALSE(r.exhaustFanRelay.last);

  r.transport.simulateConnect();
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(ALARM_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(ALARM_STATE)->retain);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(EXHAUST_FAN_STATE)->payload.c_str());
  TEST_ASSERT_TRUE(r.transport.last(EXHAUST_FAN_STATE)->retain);
}

void test_guard_outputs_switch_and_report() {
  GuardSwitchRig r;
  r.transport.simulateConnect();
  r.transport.simulateMessage(ALARM_CMD, "{\"on\":true}");
  TEST_ASSERT_TRUE(r.alarmOutput.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(ALARM_STATE)->payload.c_str());
  r.transport.simulateMessage(ALARM_CMD, "{\"on\":false}");
  TEST_ASSERT_FALSE(r.alarmOutput.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(ALARM_STATE)->payload.c_str());

  r.transport.simulateMessage(EXHAUST_FAN_CMD, "{\"on\":true}");
  TEST_ASSERT_TRUE(r.exhaustFanRelay.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":true}", r.transport.last(EXHAUST_FAN_STATE)->payload.c_str());
  r.transport.simulateMessage(EXHAUST_FAN_CMD, "{\"on\":false}");
  TEST_ASSERT_FALSE(r.exhaustFanRelay.last);
  TEST_ASSERT_EQUAL_STRING("{\"on\":false}", r.transport.last(EXHAUST_FAN_STATE)->payload.c_str());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_door_starts_at_first_position);
  RUN_TEST(test_empty_position_list_does_nothing_and_errors);
  RUN_TEST(test_door_valid_command_moves_and_reports);
  RUN_TEST(test_door_bad_command_errors_and_holds);
  RUN_TEST(test_door_resends_state_on_reconnect);
  RUN_TEST(test_begin_subscribes_command_and_ping);
  RUN_TEST(test_light_is_off_at_boot);
  RUN_TEST(test_connect_publishes_online_and_retained_state);
  RUN_TEST(test_command_drives_pwm_and_reports);
  RUN_TEST(test_speed_fan_is_off_at_boot);
  RUN_TEST(test_speed_fan_accepts_on_only_command);
  RUN_TEST(test_speed_fan_level_maps_linearly_from_min);
  RUN_TEST(test_speed_fan_kick_starts_from_stopped);
  RUN_TEST(test_speed_fan_kicks_again_after_off);
  RUN_TEST(test_speed_fan_level_change_during_kick_moves_target);
  RUN_TEST(test_speed_fan_off_during_kick_stays_off);
  RUN_TEST(test_speed_fan_full_power_needs_no_kick);
  RUN_TEST(test_speed_fan_bad_command_errors_and_holds);
  RUN_TEST(test_two_lights_are_independent);
  RUN_TEST(test_bad_command_errors_without_changing_state);
  RUN_TEST(test_reconnect_resends_current_state);
  RUN_TEST(test_ping_answers_pong);
  RUN_TEST(test_unknown_topic_is_ignored);
  RUN_TEST(test_uptime_heartbeat);
  RUN_TEST(test_uptime_survives_clock_wrap);
  RUN_TEST(test_no_uptime_while_disconnected);
  RUN_TEST(test_gas_warming_up_is_null_and_not_read);
  RUN_TEST(test_gas_reads_8_samples_after_warm_up);
  RUN_TEST(test_gas_ppm_raw_is_average_of_8);
  RUN_TEST(test_gas_alarm_turns_on_at_threshold_and_publishes);
  RUN_TEST(test_gas_alarm_does_not_flicker);
  RUN_TEST(test_gas_samples_every_second_publishes_every_5s);
  RUN_TEST(test_gas_is_read_only);
  RUN_TEST(test_gas_resends_state_on_reconnect);
  RUN_TEST(test_gas_off_threshold_is_capped_at_on_threshold);
  RUN_TEST(test_switch_set_on_from_board_publishes_once);
  RUN_TEST(test_switch_lock_refuses_off_until_unlocked);
  RUN_TEST(test_gas_safety_turns_on_buzzer_and_exhaust_fan);
  RUN_TEST(test_gas_safety_clears_both_and_unlocks);
  RUN_TEST(test_gas_safety_refuses_fan_off_during_alarm);
  RUN_TEST(test_gas_safety_silenced_buzzer_stays_silent_until_next_alarm);
  RUN_TEST(test_gas_safety_works_offline_and_reports_on_reconnect);
  RUN_TEST(test_only_safety_devices_run_offline);
  RUN_TEST(test_light_sensor_is_null_before_read);
  RUN_TEST(test_light_sensor_reads_8_samples_on_connect);
  RUN_TEST(test_light_sensor_raw_is_average_of_8);
  RUN_TEST(test_light_sensor_inverts_when_ao_falls_in_light);
  RUN_TEST(test_light_sensor_dark_turns_on_at_threshold);
  RUN_TEST(test_rain_is_null_before_read);
  RUN_TEST(test_rain_reads_dry_on_connect);
  RUN_TEST(test_rain_reports_wet_at_boot);
  RUN_TEST(test_rain_needs_1s_of_wet);
  RUN_TEST(test_rain_ignores_short_noise);
  RUN_TEST(test_rain_holds_between_thresholds_and_clears_when_dry);
  RUN_TEST(test_rain_publishes_periodically);
  RUN_TEST(test_rain_accepts_no_command);
  RUN_TEST(test_light_sensor_dark_does_not_flicker);
  RUN_TEST(test_light_sensor_dark_clears_at_bright_and_holds);
  RUN_TEST(test_light_sensor_samples_every_second_publishes_every_10s);
  RUN_TEST(test_light_sensor_is_read_only);
  RUN_TEST(test_light_sensor_resends_state_on_reconnect);
  RUN_TEST(test_light_sensor_does_not_sample_offline);
  RUN_TEST(test_light_sensor_bright_threshold_is_raised_to_dark);
  RUN_TEST(test_climate_reads_on_connect_and_retains);
  RUN_TEST(test_climate_reads_every_10s);
  RUN_TEST(test_climate_read_error_publishes_null);
  RUN_TEST(test_climate_does_not_read_offline);
  RUN_TEST(test_climate_is_null_before_read);
  RUN_TEST(test_climate_resends_last_reading);
  RUN_TEST(test_climate_is_read_only);
  RUN_TEST(test_switch_is_off_at_boot);
  RUN_TEST(test_switch_toggles_and_reports);
  RUN_TEST(test_switch_bad_command_errors_and_holds);
  RUN_TEST(test_switch_resends_state_on_reconnect);
  RUN_TEST(test_oled_starts_blank_and_retains_state);
  RUN_TEST(test_oled_shows_one_and_four_lines_of_16);
  RUN_TEST(test_oled_bad_command_keeps_screen);
  RUN_TEST(test_oled_shows_vietnamese_and_reports_it);
  RUN_TEST(test_oled_resends_state_on_reconnect);

  RUN_TEST(test_binary_sensor_is_null_then_accepts_first_read);
  RUN_TEST(test_binary_sensor_accepts_stable_value_after_50ms);
  RUN_TEST(test_binary_sensor_ignores_noise_under_50ms);
  RUN_TEST(test_binary_sensor_active_low_inverts);
  RUN_TEST(test_binary_sensor_debounces_1s);
  RUN_TEST(test_window_contact_high_is_open);
  RUN_TEST(test_touch_turns_light_on);
  RUN_TEST(test_touch_turns_light_off_and_keeps_level);
  RUN_TEST(test_touch_hold_does_not_repeat);
  RUN_TEST(test_touch_ignores_noise);
  RUN_TEST(test_touch_ignores_first_read);
  RUN_TEST(test_touch_works_offline_and_reports_once);
  RUN_TEST(test_touch_and_commands_keep_state_accurate);
  RUN_TEST(test_binary_sensor_is_read_only);
  RUN_TEST(test_binary_sensor_resends_state_on_reconnect);
  RUN_TEST(test_card_event_is_not_retained);
  RUN_TEST(test_card_sends_no_state_on_connect);
  RUN_TEST(test_card_does_not_resend_uid_on_reconnect);
  RUN_TEST(test_held_card_does_not_repeat_within_2s);
  RUN_TEST(test_held_card_repeats_after_2s);
  RUN_TEST(test_different_card_is_sent_at_once);
  RUN_TEST(test_card_removed_and_returned_is_sent);
  RUN_TEST(test_no_card_sends_nothing);
  RUN_TEST(test_card_is_not_read_offline);
  RUN_TEST(test_card_reader_is_read_only);
  RUN_TEST(test_card_reader_does_not_affect_other_devices);
  RUN_TEST(test_guard_outputs_subscribe_and_start_off);
  RUN_TEST(test_guard_outputs_switch_and_report);
  return UNITY_END();
}
