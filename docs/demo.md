# Chuẩn bị và kịch bản demo

Theo kịch bản 6 phút trong `docs/plan/ke-hoach.html`, thêm phần chuẩn bị và việc cần kiểm tra trước. In ra mang theo.

## Trước buổi demo một ngày

- [ ] Nạp firmware mới nhất cho cả hai board, chạy thử đủ 18 thiết bị.
- [ ] Laptop: `bun install` ở thư mục gốc, `server/.env` đã điền, PostgreSQL chạy được.
- [ ] Trên web, thẻ **Cài đặt**: thêm thẻ từ của nhóm (quẹt một lần, bấm "Dùng UID này", đặt tên).
- [ ] Thẻ **Luật**: xóa các luật thử, để sẵn luật mẫu "Đêm chạm nút thì bật đèn nhẹ" nếu muốn khoe.
- [ ] Quay sẵn video demo để dự phòng.
- [ ] Hỏi giảng viên có được dùng bật lửa xả gas (không đánh lửa) không. Không được thì dùng nút giả lập.

## Trước giờ demo 10 phút

- [ ] Bật hotspot điện thoại riêng, laptop và hai board nối vào.
- [ ] Chạy broker, server; mở dashboard trên laptop (chiếu lên máy chiếu) và trên điện thoại.
- [ ] Hai nhãn board "đang chạy", không có dải cảnh báo vàng.
- [ ] Bật mô hình sớm ít nhất 5 phút để MQ-2 ổn định.
- [ ] Thẻ **Cài đặt**, luật "Nóng thì bật quạt": đặt "Bật khi từ" cao hơn nhiệt độ phòng 1°C, "Tắt khi dưới" bằng nhiệt độ phòng, để hà hơi là quạt chạy.
- [ ] Bấm "Về nhà" để mọi thứ về trạng thái đầu. Đóng cửa sổ phòng ngủ.
- [ ] Giọng nói: dùng Chrome trên laptop (trang `localhost`), cho phép micro, nói thử "bật đèn trần".

## Kịch bản 6 phút

| Lúc | Làm | Người xem thấy | Trên dashboard |
|---|---|---|---|
| 0:00 | Giới thiệu mô hình và mặt bằng trên dashboard | | Thẻ Điều khiển, mặt bằng nhà |
| 0:30 | Bấm số 1 trên mặt bằng; kéo thanh trượt đèn trần | Đèn sáng, sáng dần | Vòng số 1 chuyển xanh |
| 1:00 | Bấm nút giọng nói, nói "bật quạt" | Quạt chạy | Thông báo "Nghe: ..." |
| 1:30 | Bấm "Đi ngủ" trước cho nhà tối, rồi quẹt thẻ ở cửa | Cửa mở, màn hình "Chào mừng về nhà", đèn bật | Chế độ chuyển "Về nhà", nhật ký `Quẹt thẻ đã đăng ký "..." ở cửa` |
| 2:15 | Che cảm biến ánh sáng; hà hơi vào DHT22 | Đèn bật; quạt chạy | Nhật ký "Luật (trời tối)" |
| 3:00 | Thẻ Luật: bấm luật mẫu "Trời tối thì bật đèn ngủ", Lưu, rồi che cảm biến ánh sáng | Đèn ngủ sáng | Nhật ký "Luật ... chạy" |
| 3:45 | Bấm "Vắng nhà", **đợi 10 giây**, mở cửa sổ phòng ngủ | Còi kêu | Dải đỏ "Đột nhập khi vắng nhà" |
| 4:15 | Bấm "Tôi đã về, tắt báo động" trên dải đỏ | Còi tắt | Chế độ "Về nhà" |
| 4:30 | Tắt hotspot, đưa gas lại gần MQ-2 (hoặc nút "Giả lập rò gas" ở thẻ Cài đặt) | Còi và quạt hút vẫn chạy | Bật lại hotspot: dải đỏ gas, nhật ký cập nhật |
| 5:30 | Mở thẻ Nhật ký và Biểu đồ | | Toàn bộ buổi demo được ghi lại |

Nếu chỉ có mức cơ bản: bỏ các bước 1:30, 3:00, 3:45, còn khoảng 4 phút.

## Khi có sự cố

- **Đổi mạng hoặc IP máy chạy broker mà không muốn nạp lại board:** giữ nút BOOT trên board 3 giây, nối điện thoại vào WiFi `Domisen-guard` (hoặc `Domisen-comfort`), điền WiFi và broker trên trang hiện ra, bấm Lưu. Chi tiết ở `docs/architecture.md`, mục "Cấu hình WiFi và broker ngay trên board".

| Thấy | Làm |
|---|---|
| Dải vàng "Board ... mất kết nối" | Kiểm tra board có điện và cùng WiFi; đợi board tự nối lại |
| "Mất kết nối máy chủ, đang nối lại" | Cửa sổ máy chủ có báo lỗi không; chạy lại `bun run start` |
| Bấm nút báo "máy chủ chưa nối được broker MQTT" | Broker còn chạy không; mật khẩu trong `server/.env` đúng không |
| Giọng nói báo lỗi micro | Mở trang bằng `localhost` trên laptop, không dùng IP; cho phép micro trong Chrome |
| Quẹt thẻ, màn hình "Thẻ không hợp lệ" | Thêm thẻ ở thẻ Cài đặt (UID hiện ở dòng "Thẻ lạ") |
