// Lưu cấu hình mạng vào flash của board (NVS, thư viện Preferences). Mất điện vẫn còn, nạp lại firmware vẫn còn.
#pragma once
#include <shared/setup/NetConfigStore.h>

namespace domisen::adapters::esp32 {

class NvsNetConfigStore : public setup::NetConfigStore {
 public:
  std::optional<setup::NetConfig> load() override;
  bool save(const setup::NetConfig& config) override;
  void clear() override;
};

}  // namespace domisen::adapters::esp32
