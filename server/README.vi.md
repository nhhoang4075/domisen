# server

[English](README.md)

Bun + TypeScript. Nhận MQTT, lưu PostgreSQL, cung cấp API REST và WebSocket cho web.
Hành vi, API và bảng dữ liệu: [`docs/server.md`](../docs/server.md). Hợp đồng MQTT: [`docs/mqtt-topics.md`](../docs/mqtt-topics.md).

## Cài đặt (một lần)

### macOS

```bash
brew install oven-sh/bun/bun postgresql@16
brew services start postgresql@16
createdb domisen
```

Homebrew tạo sẵn người dùng PostgreSQL trùng tên tài khoản Mac, không mật khẩu, nên `DATABASE_URL=postgres://localhost:5432/domisen`.

### Windows

1. Cài Bun: mở PowerShell, chạy `powershell -c "irm bun.sh/install.ps1 | iex"`, rồi mở lại cửa sổ.
2. Cài PostgreSQL 16 bằng bộ cài ở [postgresql.org/download/windows](https://www.postgresql.org/download/windows/). Bộ cài hỏi mật khẩu cho người dùng `postgres`: ghi lại.
3. Tạo database: mở **SQL Shell (psql)** trong Start menu, đăng nhập `postgres`, gõ `CREATE DATABASE domisen;`.

`DATABASE_URL=postgres://postgres:MẬT_KHẨU@localhost:5432/domisen`.

### Cả hai

```bash
bun install                       # ở thư mục gốc domisen, cài cho cả server và web
cd server
cp .env.example .env              # Windows: copy .env.example .env
```

Mở `server/.env`, điền mật khẩu broker (người chạy broker gửi) và `DATABASE_URL`. **Không commit `.env`.**

## Chạy

Broker phải đang chạy (xem [`broker/`](../broker/README.md)).

```bash
cd server
bun run start      # hoặc bun run dev: tự chạy lại khi sửa code
```

Lần đầu server tự tạo bảng. Thấy `Server running at http://localhost:3000/` và `Connected to broker ...` là xong.
Mở <http://localhost:3000> để dùng dashboard (thư mục `web/`). Cài lên điện thoại như một app: [`web/README.md`](../web/README.vi.md#cài-lên-điện-thoại).
Thử nhanh: `curl http://localhost:3000/api/state`, hoặc gửi lệnh:

```bash
curl -X POST http://localhost:3000/api/devices/living/ceiling-light/cmd -d '{"on":true,"level":70}'
```

Windows PowerShell (`curl` ở đây là lệnh khác): `Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/devices/living/ceiling-light/cmd -Body '{"on":true,"level":70}'`.

## Kiểm tra

| Lệnh | Việc |
|---|---|
| `bun test` | Test lõi, dịch vụ, API, adapter MQTT (broker Aedes chạy trong test), store bản giả. Không cần broker hay PostgreSQL. Test HTTPS cần lệnh `openssl`, không có thì tự bỏ qua |
| `TEST_DATABASE_URL=postgres://.../domisen_test bun test` | Thêm contract test của `PostgresStore`. Database phải tên kết thúc bằng `_test` vì test xóa sạch nó |
| `bun run typecheck` | Kiểm tra kiểu TypeScript |

Windows PowerShell đặt biến môi trường kiểu khác: `$env:TEST_DATABASE_URL="postgres://..."; bun test`.

`Dockerfile` build image cho bản trên mây (context là gốc repo), xem `.railway/README.vi.md`.
