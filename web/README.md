# web

Dashboard nhà thông minh: điều khiển thiết bị, xem trạng thái theo thời gian thực, biểu đồ nhiệt độ, cảnh báo gas,
cài đặt luật tự động. React 19 + TypeScript, Bun tự gói khi server phục vụ trang (không cần Vite hay webpack).

## Chạy

Web không chạy riêng: **server phục vụ trang web** ở cùng địa chỉ với API. Làm theo [`server/README.md`](../server/README.md)
rồi mở <http://localhost:3000> trên máy tính hoặc điện thoại cùng mạng WiFi (thay `localhost` bằng IP của máy chạy server).

Khi chạy `bun run dev` trong `server/`, sửa file trong `web/src` thì trang tự tải lại.

## Tính năng

| Thẻ | Có gì |
|---|---|
| Điều khiển | Mặt bằng nhà bấm được (vị trí theo bản vẽ trong `docs/plan`), ô điều khiển từng thiết bị theo phòng |
| Biểu đồ | Nhiệt độ và độ ẩm 1 giờ, 6 giờ, 24 giờ, 7 ngày; rê chuột xem số; xem dạng bảng |
| Luật | Tạo luật "Nếu ... thì ...", có luật mẫu lấy từ kế hoạch |
| Nhật ký | Lệnh, cảnh báo, chế độ, quẹt thẻ, luật chạy; lọc và xem trang cũ hơn |
| Cài đặt | Luật có sẵn (bật tắt, ngưỡng), thẻ từ, nút giả lập rò gas cho demo |

Luôn hiện: nút bốn chế độ, dải cảnh báo (gas, đột nhập, board mất kết nối), nút ra lệnh bằng giọng nói.

**Giọng nói** dùng Web Speech API của trình duyệt, tiếng Việt (`vi-VN`). Chạy trên Chrome và Edge; Firefox chưa hỗ trợ
nên nút bị ẩn. Trình duyệt chỉ cho dùng micro khi trang mở bằng `localhost` hoặc `https`, nên trên điện thoại
(mở bằng IP) nút sẽ báo lỗi micro: demo giọng nói trên chính máy chạy server. Chrome gửi tiếng nói lên máy chủ của Google
để nhận dạng, cần Internet. Câu hiểu được: "bật đèn trần", "đèn ngủ 30 phần trăm", "mở cửa", "đóng rèm",
"thu giàn phơi", "đèn màu đỏ", "chế độ đi ngủ"... (xem `test/voice.test.ts`).

## Cấu trúc

| File | Việc |
|---|---|
| `index.html`, `src/main.tsx` | Điểm vào |
| `src/App.tsx` | Thanh trên cùng, cảnh báo, các thẻ: Điều khiển, Biểu đồ, Luật, Nhật ký, Cài đặt |
| `src/useHouse.ts` | Nối WebSocket `/ws`, tự nối lại khi mất kết nối |
| `src/houseState.ts` | Dựng trạng thái nhà từ tin WebSocket (hàm thuần, có test) |
| `src/api.ts` | Gọi API REST (`docs/server.md`, mục "API REST") |
| `src/shared.ts` | Dùng lại danh sách thiết bị, kiểm tra lệnh và kiểu dữ liệu của server, không chép lại |
| `src/voice.ts` | Hiểu câu lệnh nói thành lệnh thiết bị hoặc chế độ (thuần, có test) |
| `src/rulesText.ts` | Câu mô tả luật và luật mẫu (thuần, có test) |
| `src/components/` | Mặt bằng, ô thiết bị, biểu đồ, cảnh báo, chế độ, luật, nhật ký, thẻ từ, giọng nói |

Lệnh gửi từ web được kiểm tra bằng đúng hàm `checkCommand` của server trước khi gửi.

## Kiểm tra

Chạy trong thư mục `web` (cài một lần bằng `bun install` ở thư mục gốc):

| Lệnh | Việc |
|---|---|
| `bun test` | Test trạng thái nhà, biểu đồ, giọng nói, mô tả luật, mặt bằng, dựng HTML của các thành phần |
| `bun run typecheck` | Kiểm tra kiểu TypeScript |
| `bun run build` | Gói thử trang web ra `web/dist` (đã gitignore), để chắc không lỗi import |
