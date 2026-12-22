# migrations

[English](README.md)

SQL thuần, `PostgresStore.migrate` chạy mỗi file một lần theo thứ tự. Số đầu tên là định danh: không dùng lại, không đổi. Muốn sửa thì thêm file mới, không sửa file đã chạy.

| File | Nội dung |
| --- | --- |
| `001_init.sql` | Số đo, sự kiện và cài đặt. |
| `002_cards.sql` | Thẻ cửa. |
| `003_user_rules.sql` | Luật người dùng. |
| `004_push_notifications.sql` | Đăng ký thông báo đẩy. |
| `005_sessions.sql` | Thiết bị đang đăng nhập; mỗi đăng ký thông báo thuộc một thiết bị. |
