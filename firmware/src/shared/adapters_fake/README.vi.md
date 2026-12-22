# adapters_fake

Bản giả dùng cho test native. Hành vi giống adapter thật (ví dụ PWM giới hạn 0..1) và có hàm để test điều khiển đầu vào, đọc đầu ra.

| File | Hành vi |
| --- | --- |
| `FakeTransport.h` | Ghi lại tin đã gửi, giả lập nối, ngắt và tin đến. Tin chỉ tới handler nếu đã đăng ký topic, như broker thật. |
| `FakeCardReader.h` | Mỗi lần `poll` lấy một kết quả đã xếp hàng; hết hàng là không có thẻ. |
| `FakeClimateSensor.h` | Test đặt giá trị lần đọc sau; rỗng là đọc lỗi. |
| Các bản giả khác | Mỗi port một bản, giữ giá trị cuối. |
