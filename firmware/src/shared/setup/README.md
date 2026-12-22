# setup

[Tiếng Việt](README.vi.md)

Network settings and the setup page (captive portal). This folder is pure: it keeps data and rules, and knows nothing about the web server or hardware.

## Files

| File | Responsibility |
| --- | --- |
| `NetConfig` | Which WiFi and broker, validation, and rules for keeping saved passwords. |
| `NetConfigStore.h` | Where settings survive power loss: `load` (`nullopt` if nothing saved), `save`, `clear` (next boot uses the defaults). |
| `SetupPortalPolicy` | When the setup WiFi opens and closes. |
| `ApplyTracker` | Result after the user presses Save: did WiFi and broker connect. |
| `SetupPage` | Builds the HTML from the templates in `web/`. |
| `web/` | The pages; `tools/embed_web.py` turns them into C++ strings at build time. |

## When the portal opens and closes

- Opens with no usable settings (and stays open), after WiFi has been lost long enough for a router reboot not to trigger it, or by holding the BOOT button.
- Opened automatically: closes once WiFi has been back for a while. Opened by button: closes only after saving or on timeout, so it does not stay on forever.
- After saving it stays open so the page can report the result, then closes a few seconds after success.

## Passwords

- Saved passwords are never printed in the page: anyone on the setup WiFi could read them. An empty password field keeps the current one only if the destination is unchanged (same WiFi name; same broker host, port and user). A password never follows to a new destination.
- The MQTT password is kept only for the same broker, otherwise anyone on the setup WiFi could point the broker at their own machine and receive it. If the user keeps the user name but changes host or port, the page asks to type the password again instead of silently dropping it.
- Passwords are not trimmed, since spaces can be part of them; the other fields are.

## Input and page rules

- Limits: SSID up to 32 bytes, WPA2 password 8 to 63 characters, host up to 63.
- Hosts such as `my-device.local` are resolved through mDNS because the router does not know them.
- `needsTls`: a broker outside the home network (not a private IPv4, not `.local`, `.lan`, `.home` or a single word) is reached over TLS.
- WiFi and broker errors are reported before the port error, in page order.
- Error codes from the address (`/?r=wifi`, `/?r=broker`) are the only ones accepted; text from outside is never echoed.
- `{{name}}` placeholders are filled in one pass and inserted text is not scanned again, so a network named `{{host}}` shows literally. Values must already be HTML-escaped (SSIDs come from strangers).
- The network list shows the strongest first, without hidden or duplicate names. It is about 4.5 rows high and scrolls inside, so inputs and Save stay on one phone screen. While scanning, skeleton rows of the same height are shown and the page reloads by itself.
