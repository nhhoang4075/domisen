// Nơi board nhớ cấu hình mạng qua các lần mất điện (flash). Lõi chỉ biết load, save, clear.
#pragma once
#include <shared/setup/NetConfig.h>

#include <optional>

namespace domisen::setup {

class NetConfigStore {
 public:
  virtual ~NetConfigStore() = default;
  // nullopt nếu chưa lưu gì.
  virtual std::optional<NetConfig> load() = 0;
  virtual bool save(const NetConfig& config) = 0;
  // Xóa cấu hình đã lưu: lần khởi động sau dùng lại mặc định trong domisen_config.h.
  virtual void clear() = 0;
};

}  // namespace domisen::setup
