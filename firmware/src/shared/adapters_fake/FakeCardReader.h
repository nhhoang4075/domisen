#pragma once
#include <shared/core/Ports.h>

#include <deque>

namespace domisen::adapters::fake {

class FakeCardReader : public core::CardReader {
 public:
  std::optional<std::string> poll() override {
    polls++;
    if (queue.empty()) return std::nullopt;
    std::optional<std::string> next = queue.front();
    queue.pop_front();
    return next;
  }

  void push(const std::string& uid) { queue.push_back(uid); }
  void pushEmpty() { queue.push_back(std::nullopt); }

  std::deque<std::optional<std::string>> queue;
  int polls = 0;
};

}
