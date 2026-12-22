#include <Arduino.h>
#include <SPI.h>
#include <shared/adapters_esp32/Rc522Reader.h>

namespace domisen::adapters::esp32 {

Rc522Reader::Rc522Reader(int ssPin, int rstPin, int sckPin, int misoPin, int mosiPin)
    : ssPin_(ssPin), sckPin_(sckPin), misoPin_(misoPin), mosiPin_(mosiPin), mfrc_(ssPin, rstPin) {}

void Rc522Reader::begin() {
  SPI.begin(sckPin_, misoPin_, mosiPin_, ssPin_);
  mfrc_.PCD_Init();
  const byte version = mfrc_.PCD_ReadRegister(MFRC522::VersionReg);
  if (version == 0x91 || version == 0x92) {
    Serial.printf("RC522 responding, chip version 0x%02X\n", version);
  } else {
    Serial.printf(
        "RC522 not responding (read 0x%02X, a real chip returns 0x91 or 0x92). Check 3.3V power and SPI wiring: "
        "SS GPIO%d, SCK GPIO%d, MOSI GPIO%d, MISO GPIO%d\n",
        version, ssPin_, sckPin_, mosiPin_, misoPin_);
  }
}

std::optional<std::string> Rc522Reader::poll() {
  if (!mfrc_.PICC_IsNewCardPresent() || !mfrc_.PICC_ReadCardSerial()) return std::nullopt;
  static const char kHex[] = "0123456789ABCDEF";
  std::string uid;
  for (byte i = 0; i < mfrc_.uid.size; i++) {
    uid += kHex[mfrc_.uid.uidByte[i] >> 4];
    uid += kHex[mfrc_.uid.uidByte[i] & 0x0F];
  }
  mfrc_.PICC_HaltA();
  mfrc_.PCD_StopCrypto1();
  return uid;
}

}
