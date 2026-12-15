-- Bảng đầu tiên của server Domisen: số đo, nhật ký, cài đặt.

-- Mỗi state board gửi lên (trừ tin retain cũ lúc server mới nối) là một dòng.
CREATE TABLE readings (
  id        bigserial   PRIMARY KEY,
  device_id text        NOT NULL,
  state     jsonb       NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX readings_device_at ON readings (device_id, at);

-- Nhật ký: lệnh, gas, board mất kết nối, cửa mở...
CREATE TABLE events (
  id        bigserial   PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  kind      text        NOT NULL,
  severity  text        NOT NULL CHECK (severity IN ('info', 'warning', 'alarm')),
  device_id text,
  message   text        NOT NULL,
  data      jsonb
);
CREATE INDEX events_at ON events (at DESC);

-- Cài đặt dạng khóa và giá trị JSON (ngưỡng nhiệt độ, chế độ hiện tại...).
CREATE TABLE settings (
  key        text        PRIMARY KEY,
  value      jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
