#pragma once
#include <MFRC522.h>
#include <shared/core/Ports.h>

namespace domisen::adapters::esp32 {

class Rc522Reader : public core::CardReader {
 public:
  Rc522Reader(int ssPin, int rstPin, int sckPin, int misoPin, int mosiPin);
  void begin();
  std::optional<std::string> poll() override;

 private:
  int ssPin_, sckPin_, misoPin_, mosiPin_;
  MFRC522 mfrc_;
};

}
