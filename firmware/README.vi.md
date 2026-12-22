# Firmware

Hai board ESP32 build bằng PlatformIO (nền Arduino): `guard` (cửa, bếp, an ninh) và `comfort` (phòng khách, phòng ngủ, ban công). Mã theo kiểu ports and adapters: luật là thuần, chạy được trên laptop; phần cứng chỉ nằm trong adapter và `main.cpp` của từng board. File mã không có chú thích, lý do nằm trong README của từng thư mục.

## Thư mục

| Thư mục | Nội dung |
| --- | --- |
| `src/guard`, `src/comfort` | Lắp ráp một board: chân, hằng số chỉnh, thiết bị, quy tắc an toàn. |
| `src/shared/core` | Luật thuần và các port (interface) chúng cần. |
| `src/shared/protocol` | Tên topic MQTT và payload JSON. |
| `src/shared/services` | Thiết bị và `Hub` nối chúng với broker. |
| `src/shared/setup` | Cấu hình mạng và trang cấu hình (captive portal), phần thuần. |
| `src/shared/adapters_esp32` | Phần cứng thật, WiFi và MQTT. |
| `src/shared/adapters_fake` | Bản giả dùng cho test. |
| `test` | Test native. |
| `tools` | Script build và kiểm tra. |
| `include` | Cấu hình trên máy. |

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `pio test -e native` | Test core, protocol, services, contract, không cần board. |
| `pio run -e guard`, `pio run -e comfort` | Build một board. |
| `pio run -e comfort -t upload` | Nạp một board (mỗi lần một board cắm USB). |
| `bash tools/check-purity.sh` | Báo lỗi nếu phần thuần dính phần cứng hay adapter. |
| `bash tools/setup-editor.sh` | Cho Zed hiểu mã, xem `tools/README.vi.md`. |

## Cấu hình

Chép `include/domisen_config.example.h` thành `include/domisen_config.h` (git bỏ qua) rồi điền.

| Tên | Ý nghĩa |
| --- | --- |
| `WIFI_SSID`, `WIFI_PASS` | Mạng mặc định, dùng khi board chưa lưu gì. |
| `MQTT_HOST`, `MQTT_PORT` | Địa chỉ broker. Host là IP máy chạy Mosquitto (macOS: `ipconfig getifaddr en0`, Windows: `ipconfig`). Tên ở ngoài mạng nhà thì nối bằng TLS, xem `.railway/README.vi.md`. |
| `MQTT_USER`, `MQTT_PASS` | Để trống nếu broker chưa bật mật khẩu. |
| `SETUP_AP_PASS` | Mật khẩu WiFi cấu hình của board (`Domisen-guard`, `Domisen-comfort`), ít nhất 8 ký tự. Ngắn hơn thì WiFi cấu hình mở. Không khai báo thì mặc định là `domisen-setup`. |

Cấu hình lưu từ trang cấu hình được ưu tiên hơn các giá trị mặc định này, xem `src/shared/setup/README.vi.md`.
