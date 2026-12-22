# public

[English](README.md)

File của app cài được: `manifest.webmanifest`, `sw.js` và `icons/`. Server phục vụ `sw.js` và `icons/` ở đường dẫn cố định (`server/src/pwa.ts`). Icon PNG vẽ từ SVG, ví dụ `rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png`.

## sw.js

Chỉ giữ khung trang (HTML, JS, CSS, icon), lấy mạng trước, lỗi mới dùng bộ đệm. Không bao giờ lưu đệm API hay WebSocket nên trạng thái thiết bị luôn là thật. Đồng thời hiện thông báo Web Push `{ title, body, tag }`; cùng tag thì thay thông báo cũ và báo lại, bấm vào thì mở hoặc đưa dashboard lên trước.
