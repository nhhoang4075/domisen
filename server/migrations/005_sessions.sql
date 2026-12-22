CREATE TABLE sessions (
  id           text        PRIMARY KEY,
  name         text        NOT NULL,
  ip           text        NOT NULL,
  key_hash     text        NOT NULL,
  created_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL
);

ALTER TABLE push_subscriptions ADD COLUMN session_id text REFERENCES sessions(id) ON DELETE CASCADE;
