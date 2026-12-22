#pragma once
#include <shared/setup/NetConfig.h>

#include <optional>

namespace domisen::setup {

class NetConfigStore {
 public:
  virtual ~NetConfigStore() = default;
  virtual std::optional<NetConfig> load() = 0;
  virtual bool save(const NetConfig& config) = 0;
  virtual void clear() = 0;
};

}
