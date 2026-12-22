# Tools

[Tiếng Việt](README.vi.md)

| File | Job |
| --- | --- |
| `check-purity.sh` | Fails if `core`, `protocol`, `services` or `adapters_fake` use hardware, network libraries or forbidden layers. `setup` may mention WiFi but not hardware libraries. |
| `embed_web.py` | PlatformIO pre-build step: minifies the pages in `src/shared/setup/web`, inlines CSS and favicon, removes HTML comments and writes `domisen_web.h` in the build folder. |
| `setup-editor.sh` | Lets Zed (clangd) find the ESP32 headers. Run once after cloning and again after adding a library or editing `platformio.ini`. The generated `compile_commands.json` and `.clangd` hold machine paths, do not commit them. VS Code with PlatformIO IDE does not need it. |
