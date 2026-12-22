# Công cụ

| File | Việc |
| --- | --- |
| `check-purity.sh` | Báo lỗi nếu `core`, `protocol`, `services`, `adapters_fake` dùng phần cứng, thư viện mạng hay tầng bị cấm. `setup` được nói về WiFi nhưng không dùng thư viện phần cứng. |
| `embed_web.py` | Bước trước build của PlatformIO: thu gọn các trang trong `src/shared/setup/web`, nhúng CSS và favicon, bỏ chú thích HTML, ghi `domisen_web.h` vào thư mục build. |
| `setup-editor.sh` | Cho Zed (clangd) tìm được header của ESP32. Chạy một lần sau khi clone và khi thêm thư viện hoặc sửa `platformio.ini`. `compile_commands.json` và `.clangd` sinh ra chứa đường dẫn riêng của máy, không commit. Dùng VS Code với PlatformIO IDE thì không cần. |
