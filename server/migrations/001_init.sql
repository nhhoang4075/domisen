CREATE TABLE readings (
  id        bigserial   PRIMARY KEY,
  device_id text        NOT NULL,
  state     jsonb       NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX readings_device_at ON readings (device_id, at);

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

CREATE TABLE settings (
  key        text        PRIMARY KEY,
  value      jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
