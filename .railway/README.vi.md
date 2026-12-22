# Deploy lên Railway

Bản Domisen trên mây ở <https://domisen.nguyenhuyhoang.work>, viết thành code trong `railway.ts` (Railway IaC, `partial = "domisen"`, file chỉ quản những tài nguyên liệt kê trong đó). Deploy bằng cách Railway tự build từ GitHub nhánh `main`; không dùng `railway up`.

## Dịch vụ

| Dịch vụ | Build | Việc | Mở ra ngoài |
| --- | --- | --- | --- |
| `server` | `server/Dockerfile` (context là gốc repo) | API, WebSocket và dashboard | `domisen.nguyenhuyhoang.work`, health check `/api/health` |
| `mosquitto` | `broker/Dockerfile` | Broker MQTT cho board | chỉ mạng nội bộ cho tới khi có TLS |
| `Postgres` | Template của Railway, không nằm trong `railway.ts` | Database; `server` tự chạy migration lúc khởi động | mạng nội bộ |

Cả ba chạy ở Singapore (`asia-southeast1-eqsg3a`).

## Chi phí và độ bền

- **Không bật Serverless.** Railway chỉ cho dịch vụ ngủ khi nó không gửi gói nào trong vài phút. `server` giữ kết nối MQTT và pool database, `mosquitto` nói chuyện với board, nên cả hai đều không ngủ được. Server mà ngủ còn bỏ lỡ báo động gas và đột nhập.
- **Tự chạy lại khi lỗi**, tối đa 10 lần, để bản hỏng dừng hẳn chứ không lặp mãi.
- **Watch patterns:** đổi tài liệu, firmware hay test thì không deploy gì.
- **Trần tài nguyên:** mỗi dịch vụ một bản, 1 vCPU, 1 GB (`server`) hoặc 0,5 GB (`mosquitto`) RAM, để chặn tiến trình chạy loạn.
- **Broker không có volume:** board tự gửi lại state retain khi nối lại.
- **Không chạy chồng:** `server` cũ dừng rồi bản mới mới chạy, nên luật và thông báo không bao giờ chạy hai lần.

## Biến môi trường

Ghi sẵn trong `railway.ts`: thông tin kết nối, `TZ=Asia/Ho_Chi_Minh` (luật hẹn giờ dùng giờ của máy), `TRUST_PROXY=1` và `REQUIRE_ACCESS_PIN=1`.

Đặt một lần trên dashboard, giữ nguyên nhờ `preserve()`:

| Dịch vụ | Biến | Giá trị |
| --- | --- | --- |
| `mosquitto` | `MQTT_PASSWORD` | Mật khẩu ngẫu nhiên, dài; board dùng đúng mật khẩu này. |
| `server` | `ACCESS_PIN` | Từ 6 chữ số. Bàn phím chỉ nhận số, tối đa 12. |
| `server` | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Không bắt buộc, để có thông báo đẩy. Dùng cặp khóa riêng, không dùng lại cặp trên laptop. |

Chưa có `MQTT_PASSWORD` và `ACCESS_PIN` thì hai dịch vụ không khởi động.

## Deploy lần đầu

1. `railway init` (project `domisen`), rồi `railway add --database postgres`. Giữ tên dịch vụ là `Postgres`.
2. `railway config plan`, rồi `railway config apply`.
3. Đặt các biến ở trên rồi deploy.
4. Domain không nằm trong `railway.ts` (Railway IaC không đăng ký được): `railway domain domisen.nguyenhuyhoang.work --service server --port 3000` in ra bản ghi CNAME và TXT `_railway-verify`. Tạo cả hai trên Cloudflare, tắt proxy (DNS only).

## Board

Broker chưa có cổng ra Internet nên board chưa nối được bản trên mây. MQTT thường qua Internet sẽ gửi mật khẩu và lệnh mở cửa không mã hóa; TCP proxy sẽ thêm cùng lúc với listener TLS và hỗ trợ TLS trong firmware.

## Kiểm tra

`railway config plan` cho xem thay đổi mà chưa áp dụng. Sau khi apply nó vẫn báo chính sách restart và `sleepApplication` là `null → giá trị`, vì CLI đọc lại ra `null`. `bunx tsc -p ../.railway/tsconfig.json`, chạy trong `server/`, kiểm tra kiểu của file.
