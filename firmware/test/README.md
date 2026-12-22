# Native tests

[Tiếng Việt](README.vi.md)

Run with `pio test -e native`, no board needed. Devices are tested through the fakes in `src/shared/adapters_fake`. Test function names are in English.

| Folder | Scope |
| --- | --- |
| `test_core` | Pure rules. |
| `test_protocol` | Topics and payloads. |
| `test_services` | Devices and the hub. |
| `test_contracts` | Behaviour that ports and fakes must keep. |
| `test_netsetup` | Network settings, portal policy and setup page. |
