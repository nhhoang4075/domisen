# web

Dashboard nhà thông minh: điều khiển thiết bị, xem trạng thái theo thời gian thực, biểu đồ nhiệt độ, cảnh báo gas,
cài đặt luật tự động. React 19 + TypeScript, Bun tự gói khi server phục vụ trang (không cần Vite hay webpack).

## Chạy

Web không chạy riêng: **server phục vụ trang web** ở cùng địa chỉ với API. Làm theo [`server/README.md`](../server/README.md)
rồi mở <http://localhost:3000> trên máy tính hoặc điện thoại cùng mạng WiFi (thay `localhost` bằng IP của máy chạy server).

Khi chạy `bun run dev` trong `server/`, sửa file trong `web/src` thì trang tự tải lại.

## Cấu trúc

| File | Việc |
|---|---|
| `index.html`, `src/main.tsx` | Điểm vào |
| `src/App.tsx` | Thanh trên cùng, cảnh báo, các thẻ: Điều khiển, Biểu đồ, Cài đặt |
| `src/useHouse.ts` | Nối WebSocket `/ws`, tự nối lại khi mất kết nối |
| `src/houseState.ts` | Dựng trạng thái nhà từ tin WebSocket (hàm thuần, có test) |
| `src/api.ts` | Gọi API REST (`docs/server.md`, mục "API REST") |
| `src/shared.ts` | Dùng lại danh sách thiết bị, kiểm tra lệnh và kiểu dữ liệu của server, không chép lại |
| `src/components/` | Ô thiết bị, biểu đồ, cảnh báo, cài đặt luật |

Lệnh gửi từ web được kiểm tra bằng đúng hàm `checkCommand` của server trước khi gửi.

## Kiểm tra

Chạy trong thư mục `web` (cài một lần bằng `bun install` ở thư mục gốc):

| Lệnh | Việc |
|---|---|
| `bun test` | Test trạng thái nhà, biểu đồ, dựng HTML của mọi ô thiết bị |
| `bun run typecheck` | Kiểm tra kiểu TypeScript |
| `bun run build` | Gói thử trang web ra `web/dist` (đã gitignore), để chắc không lỗi import |
