#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

pio run -e comfort -t compiledb

TC="$HOME/.platformio/packages/toolchain-xtensa-esp32"
CXX="$(ls -d "$TC"/xtensa-esp32-elf/include/c++/* | head -1)"

cat > .clangd <<CFG
CompileFlags:
  Compiler: clang++
  Add: [--target=armv7em-none-eabi, -D__XTENSA__=1, -isystem$CXX, -isystem$CXX/xtensa-esp32-elf, -isystem$TC/xtensa-esp32-elf/include]
  Remove: [-mlongcalls, -mtext-section-literals, -fstrict-volatile-bitfields, -fno-tree-switch-conversion, -freorder-blocks, -mfix-esp32-psram-cache-issue, -fno-shrink-wrap, -mno-target-align, -mforce-l32]
CFG
echo "Done. Reopen the file."
