#pragma once
#include <shared/setup/NetConfigStore.h>

namespace domisen::adapters::fake {

class FakeNetConfigStore : public setup::NetConfigStore {
 public:
  std::optional<setup::NetConfig> load() override { return saved_; }
  bool save(const setup::NetConfig& config) override {
    if (failSave_) return false;
    saved_ = config;
    ++saves_;
    return true;
  }
  void clear() override { saved_.reset(); }

  void failNextSaves(bool fail) { failSave_ = fail; }
  int saves() const { return saves_; }

 private:
  std::optional<setup::NetConfig> saved_;
  bool failSave_ = false;
  int saves_ = 0;
};

}  // namespace domisen::adapters::fake
