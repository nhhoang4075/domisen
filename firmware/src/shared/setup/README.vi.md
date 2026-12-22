# setup

Cấu hình mạng và trang cấu hình (captive portal). Thư mục này thuần: giữ dữ liệu và luật, không biết máy chủ web hay phần cứng.

## File

| File | Việc |
| --- | --- |
| `NetConfig` | WiFi nào, broker nào, kiểm tra hợp lệ và luật giữ mật khẩu đã lưu. |
| `NetConfigStore.h` | Nơi cấu hình còn lại sau mất điện: `load` (`nullopt` nếu chưa lưu), `save`, `clear` (lần sau dùng mặc định). |
| `SetupPortalPolicy` | Khi nào WiFi cấu hình mở và đóng. |
| `ApplyTracker` | Kết quả sau khi bấm Lưu: WiFi và broker có nối được không. |
| `SetupPage` | Dựng HTML từ mẫu trong `web/`. |
| `web/` | Các trang; `tools/embed_web.py` chuyển thành chuỗi C++ lúc build. |

## Khi nào portal mở và đóng

- Mở khi chưa có cấu hình dùng được (và giữ mở), khi mất WiFi đủ lâu (router khởi động lại không kích hoạt), hoặc giữ nút BOOT.
- Mở tự động: đóng khi WiFi đã về được một lúc. Mở bằng nút: chỉ đóng khi lưu hoặc hết giờ, để không phát mãi.
- Lưu xong vẫn mở để trang báo kết quả, nối được vài giây sau thì đóng.

## Mật khẩu

- Mật khẩu đã lưu không bao giờ in ra trang: ai vào được WiFi cấu hình cũng đọc được. Ô mật khẩu để trống chỉ giữ mật khẩu cũ khi đích không đổi (cùng tên WiFi; cùng địa chỉ, cổng và tên đăng nhập broker). Mật khẩu không đi theo sang đích mới.
- Mật khẩu MQTT chỉ giữ cho đúng broker cũ, nếu không ai vào được WiFi cấu hình cũng trỏ broker sang máy họ để nhận mật khẩu. Giữ tên đăng nhập nhưng đổi địa chỉ hoặc cổng thì trang yêu cầu nhập lại, không âm thầm bỏ.
- Không cắt khoảng trắng của mật khẩu vì nó có thể là một phần của mật khẩu; các ô khác thì có.

## Luật đầu vào và trang

- Giới hạn: tên WiFi 32 byte, mật khẩu WPA2 8 đến 63 ký tự, host 63.
- Host dạng `my-device.local` được dò qua mDNS vì router không biết tên này.
- `needsTls`: broker ở ngoài mạng nhà (không phải IPv4 nội bộ, không phải `.local`, `.lan`, `.home` hay tên một từ) thì nối bằng TLS.
- Lỗi WiFi và broker được báo trước lỗi cổng, theo thứ tự trên trang.
- Chỉ nhận mã lỗi `/?r=wifi`, `/?r=broker`; không lặp lại chữ người ngoài gửi.
- Chỗ trống `{{tên}}` được điền một lượt và không quét lại phần vừa điền, nên mạng tên `{{host}}` hiện nguyên chữ. Giá trị truyền vào phải đã escape HTML (tên WiFi do người lạ đặt).
- Danh sách mạng xếp mạnh nhất trước, bỏ mạng ẩn và trùng tên. Cao khoảng 4 hàng rưỡi rồi cuộn bên trong, để ô nhập và nút Lưu vẫn nằm trong một màn hình điện thoại. Đang quét thì hiện khung chờ cùng chiều cao và tự tải lại.
