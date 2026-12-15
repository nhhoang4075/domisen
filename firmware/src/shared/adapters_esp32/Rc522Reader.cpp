#include <Arduino.h>
#include <SPI.h>
#include <shared/adapters_esp32/Rc522Reader.h>

namespace domisen::adapters::esp32 {

Rc522Reader::Rc522Reader(int ssPin, int rstPin, int sckPin, int misoPin, int mosiPin)
    : ssPin_(ssPin), sckPin_(sckPin), misoPin_(misoPin), mosiPin_(mosiPin), mfrc_(ssPin, rstPin) {}

void Rc522Reader::begin() {
  SPI.begin(sckPin_, misoPin_, mosiPin_, ssPin_);
  mfrc_.PCD_Init();
  // Đọc thanh ghi phiên bản để biết dây SPI và nguồn có đúng không. Chip thật trả 0x91 hoặc 0x92.
  const byte version = mfrc_.PCD_ReadRegister(MFRC522::VersionReg);
  if (version == 0x91 || version == 0x92) {
    Serial.printf("RC522 phản hồi, phiên bản chip 0x%02X\n", version);
  } else {
    Serial.printf(
        "RC522 không phản hồi (đọc được 0x%02X, chip thật trả 0x91 hoặc 0x92). Kiểm tra nguồn 3,3V và dây SPI: "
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
  mfrc_.PICC_HaltA();  // cho thẻ nghỉ, để thẻ còn nằm trên đầu đọc không bị đọc lại ngay
  mfrc_.PCD_StopCrypto1();
  return uid;
}

}  // namespace domisen::adapters::esp32
