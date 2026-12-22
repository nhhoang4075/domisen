# components

[Tiếng Việt](README.vi.md)

| File | What it shows |
| --- | --- |
| `Home`, `HouseMap`, `RoomPanel`, `DeviceCard` | Floor plan, selected room and its device controls. |
| `ModeDock`, `Voice` | Modes and voice control. |
| `Happening`, `EventLog`, `Alerts` | What is going on, the log, alerts and toasts. |
| `ClimateChart` | Charts. |
| `RulesEditor`, `FixedRules`, `ScheduleForm` | Automation. |
| `Settings`, `BoardsPanel`, `Cards`, `PushPanel`, `ThemeSwitch` | Settings. |
| `ConfirmDialog`, `Login` | Confirmation popup and PIN screen. |

## Behaviour

- "Add rule" has two tabs, conditions and schedule; both live in one dialog.
- Commands are checked with the server's own function before sending.
- A device on a lost board shows "no signal" instead of an old value; the room label says it once.
- Sliders appear only while the device is on and send on release, not while dragging.
- The door display text is edited in a separate field opened from the row.
- Clicking the floor plan with a mouse or finger takes no focus (no focus ring); keyboard Tab still does. The room label measures real text because fonts differ in width.
- The confirm dialog uses `<dialog>` (focus trap, Esc). Cancel comes first so Enter does not open the door; clicking the backdrop cancels.
- Custom select: Esc closes only the menu (capture phase), and inside a dialog it must render in that dialog because `showModal` is on the top layer.
- The chart thresholds repeat the firmware constants (`kGasAlarmOnRaw`, `kGasAlarmOffRaw`, `kRainWetBelowRaw`, `kRainDryAtOrAboveRaw`). Change both together.
- Voice only acts on the final result so a half sentence never switches a device. It is hidden where unsupported.
- Gas moves the view to the kitchen.
