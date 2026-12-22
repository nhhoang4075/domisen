# server/src

[English](README.md)

Kiểu ports and adapters. `core` và `services` chỉ biết port nên test được bằng bản giả.

| File, thư mục | Việc |
| --- | --- |
| `main.ts` | Điểm vào: đọc cấu hình, nối PostgreSQL và broker, lắp các phần lại. |
| `config.ts` | Cấu hình từ biến môi trường (Bun tự nạp `server/.env`). Thiếu thì dừng và nói rõ, không đoán. |
| `http.ts` | API REST và WebSocket bằng `Bun.serve`. |
| `pwa.ts` | File đường dẫn cố định của app cài được. |
| `core/` | Luật thuần và kiểu dữ liệu. |
| `services/` | Hành vi dùng các port. |
| `adapters/` | MQTT, PostgreSQL, Web Push và bản giả. |
| `types/` | Kiểu tối thiểu cho `web-push` 4.0.0 (thư viện không kèm kiểu). |

## main.ts

- Đọc file TLS lúc khởi động, thiếu file nào thì dừng và nói tên. Khóa VAPID sai cũng lỗi ngay, không âm thầm bỏ qua.
- Tắt server có giới hạn thời gian: server treo mà còn nối broker sẽ gửi lệnh trùng với server mới. Ctrl+C lần hai thì thoát ngay. Đóng cả WebSocket đang mở, nếu không `stop()` chờ mãi.

## http.ts

- Đường dẫn và nội dung ở `docs/server.md`. Web gửi lệnh qua REST; WebSocket chỉ đẩy xuống.
- Có PIN thì mọi đường dẫn `/api` trừ loại công khai cần `Authorization: Bearer <token>`; WebSocket dùng `?token=` vì trình duyệt không đặt được tiêu đề.
- `HttpError` thành mã tương ứng, lỗi khác thành 500.
- Biểu đồ khoảng 360 điểm, mỗi điểm tối thiểu 10 giây (board gửi mỗi 10 giây).
- Chưa cấu hình VAPID thì chỉ có `/api/push/key` trả 404 để web ẩn nút.
- Thẻ lạ vừa quẹt mà đã đăng ký thì không còn là thẻ lạ.
- TLS nhận nội dung PEM, không phải đường dẫn. `protectRoutes` bọc handler nên mất kiểu của Bun; kiểu đã kiểm ở nơi định nghĩa.

## pwa.ts

`pageRoutes` trả web ở mọi đường dẫn tab trong `web/src/pages.ts`, nên tải lại `/charts` vẫn chạy.

Service worker phải ở `/sw.js` để quản lý cả trang, manifest trỏ tới `/icons/...`, nên các file này không qua bộ gói của Bun. Trả với `no-cache` để điện thoại nhận `sw.js` mới ở lần mở sau.
