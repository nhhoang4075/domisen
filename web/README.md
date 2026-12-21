# web

Dashboard nhà thông minh: điều khiển thiết bị, xem trạng thái theo thời gian thực, biểu đồ nhiệt độ, cảnh báo gas,
cài đặt luật tự động. React 19 + TypeScript, Bun tự gói khi server phục vụ trang (không cần Vite hay webpack).

## Chạy

Web không chạy riêng: **server phục vụ trang web** ở cùng địa chỉ với API. Làm theo [`server/README.md`](../server/README.md)
rồi mở <http://localhost:3000> trên máy tính hoặc điện thoại cùng mạng WiFi (thay `localhost` bằng IP của máy chạy server).

Khi chạy `bun run dev` trong `server/`, sửa file trong `web/src` thì trang tự tải lại.

## Tính năng

| Thẻ (địa chỉ) | Có gì |
|---|---|
| Nhà (`#nha`) | Mặt bằng nhà bấm được (vị trí theo bản vẽ trong `docs/plan`), bấm phòng để xem và điều khiển thiết bị của phòng, "Gần đây", ai vừa về lúc nào (từ lần quẹt thẻ gần nhất), nhiệt độ, độ ẩm |
| Biểu đồ (`#bieu-do`) | Nhiệt độ, độ ẩm, khí gas (kèm vạch báo động 1200 và ngừng báo 1000, "mức nền"), ánh sáng và mưa (kèm vạch ướt dưới 3300, khô từ 3800); 1 giờ, 6 giờ, 24 giờ, 7 ngày; rê chuột xem số |
| Tự động (`#tu-dong`) | Luật có sẵn của server (bật tắt, ngưỡng) và luật tự tạo "Nếu ... thì ...", hẹn giờ, luật mẫu |
| Nhật ký (`#nhat-ky`) | Lệnh, cảnh báo, chế độ, quẹt thẻ, luật chạy; chia theo ngày, lọc, xem trang cũ hơn, xuất CSV |
| Cài đặt (`#cai-dat`) | Bo mạch, thẻ từ, giao diện sáng/tối/tự động, thông báo đẩy, khóa PIN, nút giả lập rò gas cho demo |

Luôn hiện: thanh bốn chế độ (rê chuột xem mỗi chế độ làm gì), nút ra lệnh bằng giọng nói, dải cảnh báo (gas, đột nhập,
board mất kết nối, server mất broker).

**Lối tắt trên màn hình chính điện thoại:** `manifest.webmanifest` có `shortcuts` tới `/?mode=sleep`, `away`, `home`, `guest`.
Mở lối tắt chỉ hiện hộp xác nhận, không tự đổi chế độ (một đường dẫn ai đó gửi tới không được phép mở cửa nhà).
Chỉ Chrome và Edge trên Android hiện lối tắt khi nhấn giữ biểu tượng; iPhone (Safari) bỏ qua `shortcuts`.

**Phản hồi khi bấm:**

- Gửi lệnh xong, ô thiết bị hiện "đang gửi..." tới khi board gửi lại state. Sau 5 giây chưa thấy thì hiện
  "board chưa trả lời" và báo ở góc màn hình (board treo, mất WiFi, chưa nạp firmware).
- Board từ chối lệnh (ví dụ tắt quạt hút khi đang có gas) thì hiện lý do board gửi.
- Hỏi lại trước khi mở cửa chính, chọn "Về nhà" (mở cửa) và rời "Vắng nhà" (tắt chống trộm).
- Mất WebSocket thì phần dưới mờ đi, kèm dòng "số liệu có thể đã cũ", tới khi nối lại.
- Chữ trên nền màu đủ tương phản 4,5:1 ở cả chế độ sáng và tối (mặc định theo cài đặt máy, hoặc chọn Sáng, Tối ở góc trên; trình duyệt nhớ lựa chọn).

**Giọng nói** dùng Web Speech API của trình duyệt, tiếng Việt (`vi-VN`). Chạy trên Chrome và Edge; Firefox chưa hỗ trợ
nên nút bị ẩn. Trình duyệt chỉ cho dùng micro khi trang mở bằng `localhost` hoặc `https`, nên trên điện thoại
mở bằng `http://<IP>` nút sẽ báo lỗi micro: demo giọng nói trên chính máy chạy server, hoặc mở bằng `https` (mục "Cài lên điện thoại"). Chrome gửi tiếng nói lên máy chủ của Google
để nhận dạng, cần Internet. Câu hiểu được: "bật đèn trần", "đèn ngủ 30 phần trăm", "mở cửa", "đóng cửa",
"tắt quạt hút", "chế độ đi ngủ"... (xem `test/voice.test.ts`).

## Cài lên điện thoại

Dashboard cài được lên màn hình chính như một app (PWA, ứng dụng web cài được): có biểu tượng riêng, mở ra không có
thanh địa chỉ, thanh thẻ nằm ở đáy màn hình. Không cần app riêng cho iOS hay Android: mọi điều khiển vẫn là trang web này.
Điện thoại phải cùng WiFi với laptop chạy server, và server phải đang chạy.

Trình duyệt chỉ cho **cài app, dùng service worker và dùng micro** khi trang mở bằng `https` hoặc `localhost`
([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)).
Trên điện thoại trang mở bằng IP của laptop, nên có hai cách:

| | Cách 1: `http` (không cần làm gì thêm) | Cách 2: `https` (cần chứng chỉ) |
|---|---|---|
| Điều khiển, trạng thái, biểu đồ, luật, nhật ký | Có | Có |
| Biểu tượng trên màn hình chính | Chỉ là lối tắt tới trang | App cài đặt đầy đủ |
| Service worker (mở nhanh, còn khung trang khi mất mạng) | Không | Có |
| Thông báo đẩy về điện thoại | Không | Có (cần cấu hình `VAPID_*`, xem bên dưới) |
| Giọng nói | Không (trình duyệt chặn micro) | Được phép dùng micro; chưa thử trên Android và iPhone thật |

### Cách 1: lối tắt qua `http`

1. Trên laptop, tìm IP: Mac `ipconfig getifaddr en0`, Windows `ipconfig` (dòng IPv4).
2. Trên điện thoại mở `http://<IP laptop>:3000`.
3. Android (Chrome): menu ⋮ > **Thêm vào màn hình chính**. iPhone (Safari): nút Chia sẻ > **Thêm vào MH chính**.

### Cách 2: app đầy đủ qua `https`

Dùng [mkcert](https://github.com/FiloSottile/mkcert) để tạo chứng chỉ cho mạng nội bộ. Làm một lần trên laptop chạy server:

1. Cài mkcert: Mac `brew install mkcert`, Windows `choco install mkcert` hoặc `scoop bucket add extras` rồi `scoop install mkcert`.
2. Tạo CA riêng của máy và cho laptop tin nó: `mkcert -install`.
3. Tạo chứng chỉ cho laptop (thay `192.168.1.10` bằng IP laptop; IP đổi thì tạo lại):

   ```bash
   cd server
   mkdir certs
   mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 192.168.1.10
   ```

4. Thêm vào `server/.env` rồi chạy lại server (`server/certs/` đã có trong `.gitignore`, không commit):

   ```
   TLS_CERT_FILE=certs/cert.pem
   TLS_KEY_FILE=certs/key.pem
   ```

   Server in `Server chạy ở https://localhost:3000/`. Từ giờ trên laptop cũng mở bằng `https://localhost:3000`.

5. Cho điện thoại tin CA của mkcert. File cần gửi là `rootCA.pem` trong thư mục mà `mkcert -CAROOT` in ra.
   **Chỉ gửi `rootCA.pem`, không bao giờ gửi `rootCA-key.pem`**: ai có file khóa đó tạo được chứng chỉ giả mà máy bạn tin.
   - iPhone: gửi `rootCA.pem` qua AirDrop hoặc email, mở file để cài hồ sơ (Cài đặt > Đã tải về hồ sơ),
     rồi vào Cài đặt > Cài đặt chung > Giới thiệu > Cài đặt tin cậy chứng nhận, bật tin cậy cho chứng chỉ mkcert.
   - Android: Cài đặt > Bảo mật > Mã hóa và thông tin xác thực > Cài đặt chứng chỉ > Chứng chỉ CA (tên mục khác nhau theo hãng máy).
     Một số máy hoặc bản Chrome không tin CA do người dùng tự cài; khi đó trang vẫn báo "không an toàn", dùng Cách 1.
6. Trên điện thoại mở `https://<IP laptop>:3000`, rồi cài:
   - Android (Chrome): menu ⋮ > **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**).
   - iPhone: nút Chia sẻ > **Thêm vào MH chính**. iOS 16.4 trở lên làm được từ Safari, Chrome, Edge hoặc Firefox; bản cũ hơn chỉ từ Safari.

Board ESP32 và broker không đổi gì: HTTPS chỉ là đường giữa trình duyệt và server.

### Thông báo về điện thoại

Báo động (gas, đột nhập, board mất kết nối lâu) có thể hiện về điện thoại kể cả khi không mở trang. Cần `https` (Cách 2),
và trên iPhone phải mở app từ biểu tượng ở Màn hình chính (iOS 16.4 trở lên). Làm một lần:

1. Tạo cặp khóa: `bunx web-push generate-vapid-keys`.
2. Điền vào `server/.env` cả ba biến `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:<email liên hệ>`), rồi chạy lại server.
   Khóa riêng không đưa lên git; `server/.env` đã được bỏ qua.
3. Trên điện thoại mở tab **Cài đặt**, bấm **Bật thông báo trên thiết bị này**, cho phép thông báo, rồi bấm **Gửi thử**.

Chi tiết và giới hạn: `docs/server.md`, mục "Thông báo đẩy".

### Mất kết nối

App không có dữ liệu riêng: mọi trạng thái lấy từ server. Mất WiFi hoặc server tắt thì app vẫn mở được khung trang
(Cách 2), hiện "Mất kết nối máy chủ, đang nối lại" và tự nối lại khi có mạng. Service worker (`public/sw.js`) không bao giờ
lưu đệm API hay WebSocket, nên trạng thái thiết bị trên app luôn là thật.

## Cấu trúc

| File | Việc |
|---|---|
| `index.html`, `src/main.tsx` | Điểm vào |
| `public/` | App trên điện thoại: `manifest.webmanifest`, `sw.js` (service worker), `icons/` (PNG vẽ từ `icon.svg` và `icon-maskable.svg`, ví dụ `rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png`). Server phục vụ `sw.js` và `icons/` ở đường dẫn cố định (`server/src/pwa.ts`) |
| `src/pwa.ts` | Đăng ký service worker, chỉ khi trang mở bằng `https` hoặc `localhost` |
| `src/App.tsx` | Thanh trên cùng, cảnh báo, năm thẻ: Nhà, Biểu đồ, Tự động, Nhật ký, Cài đặt |
| `src/useHouse.ts` | Nối WebSocket `/ws`, tự nối lại khi mất kết nối |
| `src/houseState.ts` | Dựng trạng thái nhà từ tin WebSocket (hàm thuần, có test) |
| `src/api.ts` | Gọi API REST (`docs/server.md`, mục "API REST") |
| `src/shared.ts` | Dùng lại danh sách thiết bị, kiểm tra lệnh và kiểu dữ liệu của server, không chép lại |
| `src/pending.ts` | Lệnh đang chờ board trả lời, báo khi quá 5 giây (sổ thuần, có test) |
| `src/confirm.ts`, `src/mode.ts` | Câu hỏi lại (popup `components/ConfirmDialog.tsx`) trước khi mở cửa, tắt chống trộm, xóa thẻ hay luật; đổi chế độ (thuần, có test) |
| `src/modes.ts`, `src/shortcut.ts` | Bốn chế độ và việc mỗi chế độ làm; lối tắt `?mode=` (thuần, có test) |
| `src/csv.ts` | Xuất nhật ký ra CSV (thuần, có test) |
| `src/voice.ts` | Hiểu câu lệnh nói thành lệnh thiết bị hoặc chế độ (thuần, có test) |
| `src/rulesText.ts` | Câu mô tả luật và luật mẫu (thuần, có test) |
| `src/ui.tsx`, `src/styles.css` | Bộ thành phần dùng chung (bảng, công tắc, ô chọn, hộp thoại) và bộ màu sáng/tối; mẫu thiết kế ở `design/ui-preview.html` |
| `src/components/` | Mặt bằng, ô thiết bị, biểu đồ, cảnh báo, chế độ, luật, nhật ký, thẻ từ, giọng nói |

Lệnh gửi từ web được kiểm tra bằng đúng hàm `checkCommand` của server trước khi gửi.

## Kiểm tra

Chạy trong thư mục `web` (cài một lần bằng `bun install` ở thư mục gốc):

| Lệnh | Việc |
|---|---|
| `bun test` | Test trạng thái nhà, biểu đồ, giọng nói, mô tả luật, mặt bằng, dựng HTML của các thành phần, service worker |
| `bun run typecheck` | Kiểm tra kiểu TypeScript |
| `bun run build` | Gói thử trang web ra `web/dist` (đã gitignore), để chắc không lỗi import |
