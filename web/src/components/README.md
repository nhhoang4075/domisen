# components

[Tiếng Việt](README.vi.md)

| File | What it shows |
| --- | --- |
| `Home`, `HouseMap`, `RoomPanel`, `DeviceCard` | Floor plan, selected room and its device controls. |
| `ModeDock`, `Voice` | Modes and voice control. |
| `Happening`, `EventLog`, `Alerts` | What is going on, the log, alerts and toasts. |
| `ClimateChart` | Charts. |
| `RulesEditor`, `FixedRules`, `ScheduleForm` | Automation. |
| `Settings`, `BoardsPanel`, `Cards`, `PushPanel`, `ThemeSwitch`, `DevicesPanel`, `PinForm` | Settings, signed-in devices and changing the PIN. |
| `ConfirmDialog`, `Login` | Confirmation popup and PIN screen. |

## Behaviour

- "Add rule" has two tabs, conditions and schedule; both live in one dialog.
- The floor plan moves with state: fans spin faster at higher levels, lights glow by brightness, an open door shows an open-door icon, the light sensor shows a moon when dark, the clothesline slides, rain falls, gas and alarm send waves and the flame flickers. Rain drops drip, a touched button taps, a hanger sways while outside, and the card reader, display and touch button send a ripple on a swipe, new text or touch. A tap shows a ring until the board answers, then a pop, or a shake on error or timeout. Periodic sensor readings never animate, and reduced motion turns everything off. Icons in the room list stay still; only a ring around one shows a command on its way.
- Chart lines draw in when the page opens or the range changes, not on the periodic refresh. The figures above each chart fade in when they change.
- Commands are checked with the server's own function before sending.
- A device on a lost board shows "no signal" instead of an old value; the room label says it once.
- Sliders appear only while the device is on and send on release, not while dragging.
- The door display text is edited in a separate field opened from the row.
- Clicking the floor plan with a mouse or finger takes no focus (no focus ring); keyboard Tab still does. The room label measures real text because fonts differ in width.
- The confirm dialog uses `<dialog>` (focus trap, Esc). Cancel comes first so Enter does not open the door; clicking the backdrop cancels.
- Custom select: Esc closes only the menu (capture phase), and inside a dialog it must render in that dialog because `showModal` is on the top layer.
- The chart thresholds repeat the firmware constants (`kGasAlarmOnRaw`, `kGasAlarmOffRaw`, `kRainWetBelowRaw`, `kRainDryAtOrAboveRaw`). Change both together.
- Voice acts on a final result, or after a pause when the browser never sends one, so a half sentence does not switch a device. It is hidden where unsupported.
- The log shows the address of a user action only when the line is tapped.
- Gas moves the view to the kitchen.
