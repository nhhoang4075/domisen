# web/src

[English](README.md)

Logic nằm trong hàm thuần để test không cần DOM; thành phần chỉ vẽ.

| File | Việc |
| --- | --- |
| `main.tsx`, `Root.tsx`, `App.tsx` | Điểm vào, cổng PIN, khung trang với các tab. |
| `api.ts`, `auth.ts` | Gọi REST, token PIN và mã ngẫu nhiên nhận ra trình duyệt này. |
| `pin.ts`, `sessions.ts` | Kiểm tra PIN mới và câu chữ "lần dùng cuối". |
| `useHouse.ts`, `houseState.ts` | WebSocket `/ws` và trạng thái dựng từ đó. |
| `shared.ts` | Dùng lại danh sách thiết bị, kiểm tra lệnh và kiểu của server (một nguồn, không chép). Các file đó là TypeScript thuần. |
| `pending.ts` | Lệnh đang chờ board trả lời. |
| `confirm.ts`, `mode.ts`, `rain.ts` | Hỏi lại trước việc nguy hiểm. |
| `pages.ts`, `route.ts` | Đường dẫn các tab (server cũng phục vụ đúng danh sách này) và chuyển tab trong trang. Link `#` cũ tự đổi sang path. |
| `modes.ts`, `shortcut.ts` | Bốn chế độ (khớp `server/src/core/modes.ts`) và lối tắt `?mode=`. |
| `cache.ts` | Dữ liệu của trang được giữ khi đổi tab, để tab mở ra đúng kích thước ngay. Khoá lại thì xoá. |
| `listen.ts` | Một lượt nhận giọng nói. iOS hay không đánh dấu kết quả đã xong, nên 1,5 giây không có chữ mới thì coi là hết câu, và nút dừng chạy câu đã nghe. |
| `voice.ts` | Câu nói tiếng Việt thành lệnh. |
| `rulesText.ts`, `schedule.ts` | Câu mô tả luật, luật mẫu và hẹn giờ. |
| `chart.ts`, `csv.ts`, `boards.ts`, `deviceText.ts`, `look.ts` | Tính biểu đồ, CSV, câu chữ board và thiết bị, vẻ ngoài thiết bị. |
| `viewport.ts` | Trả các thanh cố định về chỗ cũ sau khi bàn phím iPhone đóng. |
| `numberInput.ts` | Logic ô nhập số. |
| `layout.ts` | Phòng và vị trí thiết bị, theo khung `45 55 470 322` của bản vẽ `docs/plan/plan.html`. |
| `theme.ts`, `font.ts`, `motion.ts` | Giao diện, kiểu chữ và giảm chuyển động, nhớ theo trình duyệt. |
| `pwa.ts`, `push.ts` | Đăng ký service worker và Web Push. |
| `ui.tsx`, `tip.tsx`, `icons.tsx`, `logo.tsx`, `notify.ts`, `styles.css` | Phần dùng chung. Bản vẽ gốc của logo: `design/logo/mark.svg`; hai icon cửa theo mẫu của Lucide (ISC). |

## Luật

- **Đăng nhập:** token bị từ chối (hết hạn, đổi PIN) thì về màn PIN. `localStorage` bị chặn (chế độ riêng tư) thì giữ token tới khi tải lại. Trình duyệt không đặt được tiêu đề WebSocket nên token đi trong `?token=`.
- **Lựa chọn đã lưu:** truy cập `localStorage` có thể ném lỗi nên bọc hết; giao diện về theo máy, chữ về Geist. `styles.css` đọc `data-theme`, `data-font`, `data-motion` trên `<html>`.
- **Địa chỉ:** tab theo phần `#`; địa chỉ tiếng Việt cũ vẫn mở được.
- **Số liệu cũ:** mất WebSocket thì làm mờ trang để không tin nhầm.
- **Lệnh đang chờ:** board luôn trả state hoặc lỗi, nên im lặng quá hạn nghĩa là lệnh lạc. Mỗi lệnh chỉ báo một lần. Đánh dấu trước khi gọi vì board trong mạng nhà có thể trả lời trước.
- **Hỏi lại:** hàm thuần trả câu hỏi hoặc `null`. Chưa có popup nghe thì chỉ đồng ý khi ở ngoài trình duyệt, để không mở cửa mà chưa ai được hỏi.
- **Hẹn giờ:** là luật người dùng có khung giờ 1 phút và một lệnh. Không hẹn còi báo động; cửa chính chỉ hẹn đóng. Luật chỉ mở bằng form hẹn giờ khi form hiện được đúng y nguyên, nếu không thì mở trình sửa điều kiện, để lưu không làm mất gì. Khi sửa, tên tự đặt được giữ, tên tự sinh được đổi theo.
- **Giọng nói:** tên dài đứng trước ("quạt hút" không phải "quạt"); "cửa sổ" là cảm biến, không được hiểu là cửa chính.
- **CSV:** BOM để Excel đọc đúng tiếng Việt. Ô bắt đầu bằng `= + - @` hoặc tab được thêm `'` (CSV injection theo OWASP) vì nhật ký có chữ người dùng đặt.
- **Biểu đồ:** vạch chia tròn (1, 2, 5 × 10^n); `include` giữ vạch ngưỡng trong khung; số đo `null` làm đứt đường.
- **Ô số:** ô gắn thẳng vào số thì không xóa trống được, nên ô giữ chữ riêng và chỉ báo giá trị hợp lệ; rời ô thì kẹp hoặc khôi phục.
- **Push:** khóa VAPID dạng base64 cho URL được đổi ra byte; `serviceWorker.ready` có thể chờ mãi nên có giới hạn.
- **CSS:** màu tối khai báo hai nơi (theo máy và khi chọn), có test giữ cho giống nhau. Cấu trúc token theo Xóm: trung tính trước, thẻ đặt trong khay, thanh nổi.
