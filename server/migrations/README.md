# migrations

[Tiếng Việt](README.vi.md)

Plain SQL, run once each in order by `PostgresStore.migrate`. The number prefix identifies a migration: never reuse or change it. Add a new file instead of editing one that has run.

| File | Content |
| --- | --- |
| `001_init.sql` | Readings, events and settings. |
| `002_cards.sql` | Door cards. |
| `003_user_rules.sql` | User rules. |
| `004_push_notifications.sql` | Push subscriptions. |
| `005_sessions.sql` | Signed-in devices; each push subscription belongs to one. |
