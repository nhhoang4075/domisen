# Sơ đồ nối dây hai board

Hai hình dưới đây vẽ từ bảng chân trong [`gpio.md`](gpio.md) (bảng đã đổi chân ngày 07/11/2026), cách đấu từng module lấy từ [`mqtt-topics.md`](mqtt-topics.md). Dùng cho báo cáo và khi đi dây. Nếu hình và `gpio.md` khác nhau thì `gpio.md` đúng.

**Chưa đối chiếu với mạch thật.** Trước khi cấp điện, kiểm tra từng dây với board, nhất là hai dòng chữ đỏ "Cần kiểm tra".

Quy ước màu theo kế hoạch: đỏ là 5V, cam là 3,3V, đen là GND, xanh là tín hiệu.

## guard (ESP32 A): lối vào, bếp, an ninh

![Sơ đồ nối dây board guard](hinh/noi-day-guard.svg)

## comfort (ESP32 B): phòng khách, phòng ngủ, ban công

![Sơ đồ nối dây board comfort](hinh/noi-day-comfort.svg)

## Điều cần kiểm tra trên board thật

`gpio.md` chưa ghi nguồn của hai module này. Hình vẽ theo cách an toàn cho chân ESP32:

- **PIR HC-SR501 (#6):** cấp 5V. Module có ổn áp riêng nên chân OUT ra 3,3V. Đo OUT bằng đồng hồ trước khi nối vào GPIO39.
- **Cảm biến mưa (#16):** cấp 3,3V. Cấp 5V thì chân DO ra 5V, quá mức chịu của GPIO35.

Nếu nhóm đang cấp khác, sửa `gpio.md` trước (chủ dự án duyệt), rồi sửa bảng trong script và vẽ lại.

## Vẽ lại khi đổi chân

```bash
python3 docs/hinh/ve_so_do_noi_day.py
```

Script chỉ cần Python 3, không cần thư viện ngoài. Sửa bảng `BOARDS` ở đầu script cho khớp `gpio.md`, chạy lại, commit cả script và hai file SVG.

## Còn thiếu cho báo cáo

- File Fritzing (`.fzz`) cho hai board: cần mở ứng dụng Fritzing để vẽ, hình ở đây chỉ là sơ đồ nguyên lý.
- Ảnh chụp nối dây thật của từng board, rõ chân GPIO. Ảnh không được lộ mật khẩu WiFi.
