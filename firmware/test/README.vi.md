# Test native

Chạy bằng `pio test -e native`, không cần board. Thiết bị được test qua bản giả trong `src/shared/adapters_fake`. Tên hàm test bằng tiếng Anh.

| Thư mục | Phạm vi |
| --- | --- |
| `test_core` | Luật thuần. |
| `test_protocol` | Topic và payload. |
| `test_services` | Thiết bị và hub. |
| `test_contracts` | Hành vi mà port và bản giả phải giữ. |
| `test_netsetup` | Cấu hình mạng, luật portal và trang cấu hình. |
