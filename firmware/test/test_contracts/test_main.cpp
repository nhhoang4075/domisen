#include <shared/adapters_fake/FakeAnalogInput.h>
#include <shared/adapters_fake/FakeCardReader.h>
#include <shared/adapters_fake/FakeClimateSensor.h>
#include <shared/adapters_fake/FakeDigitalInput.h>
#include <shared/adapters_fake/FakeDigitalOutput.h>
#include <shared/adapters_fake/FakeTextDisplay.h>

#include <shared/adapters_fake/FakePwm.h>
#include <shared/adapters_fake/FakeTransport.h>
#include <unity.h>

using namespace domisen;

void setUp() {}
void tearDown() {}

template <typename T> void transportContract() {
  T t;
  int connects = 0;
  std::vector<std::string> received;
  t.onConnect([&] { connects++; });
  t.onMessage([&](const std::string& topic, const std::string&) { received.push_back(topic); });

  TEST_ASSERT_FALSE(t.publish("a/b", "x", false));
  t.subscribe("a/b");
  t.simulateConnect();
  TEST_ASSERT_TRUE(t.connected());
  TEST_ASSERT_EQUAL(1, connects);
  TEST_ASSERT_TRUE(t.publish("a/b", "x", true));

  t.simulateMessage("a/b", "1");
  t.simulateMessage("khac/topic", "2");
  TEST_ASSERT_EQUAL(1, received.size());

  t.simulateDisconnect();
  TEST_ASSERT_FALSE(t.connected());
  t.simulateConnect();
  TEST_ASSERT_EQUAL(2, connects);
  t.simulateMessage("a/b", "3");
  TEST_ASSERT_EQUAL(2, received.size());

  t.subscribe("a/b");
  TEST_ASSERT_EQUAL(1, t.subscriptions.size());
}

template <typename P> void pwmContract() {
  P p;
  p.write(0.5f);
  TEST_ASSERT_EQUAL_FLOAT(0.5f, p.last);
  p.write(-1.0f);
  TEST_ASSERT_EQUAL_FLOAT(0.0f, p.last);
  p.write(7.0f);
  TEST_ASSERT_EQUAL_FLOAT(1.0f, p.last);
}

template <typename S> void climateContract() {
  S s;
  s.next = core::ClimateReading{27.5f, 62.0f};
  auto ok = s.read();
  TEST_ASSERT_TRUE(ok.has_value());
  TEST_ASSERT_EQUAL_FLOAT(27.5f, ok->temp);
  TEST_ASSERT_EQUAL_FLOAT(62.0f, ok->humidity);
  s.next = std::nullopt;
  TEST_ASSERT_FALSE(s.read().has_value());
}

template <typename O> void digitalOutputContract() {
  O o;
  o.write(true);
  TEST_ASSERT_TRUE(o.last);
  o.write(false);
  TEST_ASSERT_FALSE(o.last);
}

template <typename I> void digitalInputContract() {
  I input;
  input.value = true;
  TEST_ASSERT_TRUE(input.read());
  input.value = false;
  TEST_ASSERT_FALSE(input.read());
}

template <typename I> void analogInputContract() {
  I input;
  input.value = 1830;
  TEST_ASSERT_EQUAL_UINT16(1830, input.read());
  input.value = 0;
  TEST_ASSERT_EQUAL_UINT16(0, input.read());
  input.value = 4095;
  TEST_ASSERT_EQUAL_UINT16(4095, input.read());
}

void test_fake_analog_input() { analogInputContract<adapters::fake::FakeAnalogInput>(); }

template <typename R> void cardReaderContract(R& r) {
  r.push("A3F2197C");
  auto card = r.poll();
  TEST_ASSERT_TRUE(card.has_value());
  TEST_ASSERT_EQUAL_STRING("A3F2197C", card->c_str());
  for (char c : *card) TEST_ASSERT_TRUE((c >= '0' && c <= '9') || (c >= 'A' && c <= 'F'));
  r.pushEmpty();
  TEST_ASSERT_FALSE(r.poll().has_value());
  TEST_ASSERT_FALSE(r.poll().has_value());
}

void test_fake_transport() { transportContract<adapters::fake::FakeTransport>(); }
void test_fake_pwm() { pwmContract<adapters::fake::FakePwm>(); }
void test_fake_digital_output() { digitalOutputContract<adapters::fake::FakeDigitalOutput>(); }
void test_fake_digital_input() { digitalInputContract<adapters::fake::FakeDigitalInput>(); }
void test_fake_climate() { climateContract<adapters::fake::FakeClimateSensor>(); }
void test_fake_card_reader() {
  adapters::fake::FakeCardReader reader;
  cardReaderContract(reader);
}

template <typename D> void textDisplayContract() {
  D display;
  display.show({"Xin chao", "Dong 2"});
  TEST_ASSERT_EQUAL(2, display.last.size());
  TEST_ASSERT_EQUAL_STRING("Xin chao", display.last[0].c_str());
  TEST_ASSERT_EQUAL_STRING("Dong 2", display.last[1].c_str());
}

void test_fake_text_display() { textDisplayContract<adapters::fake::FakeTextDisplay>(); }

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_fake_transport);
  RUN_TEST(test_fake_pwm);
  RUN_TEST(test_fake_climate);
  RUN_TEST(test_fake_digital_output);
  RUN_TEST(test_fake_text_display);

  RUN_TEST(test_fake_digital_input);
  RUN_TEST(test_fake_analog_input);
  RUN_TEST(test_fake_card_reader);
  return UNITY_END();
}
