#!/usr/bin/env python3
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(__file__).resolve().parent

BOARDS = {
    "guard": {
        "title": "guard: lối vào, bếp, an ninh",
        "devices": [
            {"name": "Servo cửa SG90", "pins": [("Cam (tín hiệu)", "GPIO4"), ("Đỏ", "5V"), ("Nâu", "GND")],
             "note": "Tụ 1000 µF giữa 5V và GND tại cầu đấu"},
            {"name": "OLED SSD1306 0,96\" (I2C)", "pins": [("SDA", "GPIO21"), ("SCL", "GPIO22"), ("VCC", "3V3"), ("GND", "GND")],
             "note": "Địa chỉ 0x3C"},
            {"name": "Relay quạt hút", "pins": [("IN", "GPIO32"), ("VCC", "5V"), ("GND", "GND")],
             "note": "Quạt 5V lấy điện adapter qua COM và NO của relay"},
            {"name": "Còi (buzzer thụ động)", "pins": [("I/O", "GPIO27"), ("VCC", "5V"), ("GND", "GND")],
             "note": "Kích mức thấp, firmware phát xung 3 kHz"},
            {"name": "Đầu đọc thẻ RC522 (SPI)", "pins": [("SDA (SS)", "GPIO16"), ("SCK", "GPIO17"), ("MOSI", "GPIO5"),
                                                  ("MISO", "GPIO18"), ("RST", "GPIO19"), ("3.3V", "3V3"), ("GND", "GND")],
             "note": "Chỉ cấp 3,3V"},
            {"name": "Công tắc từ MC-38", "pins": [("Dây 1", "GPIO26"), ("Dây 2", "GND")],
             "note": "Không phân cực, firmware bật INPUT_PULLUP"},
            {"name": "Cảm biến gas MQ-2", "pins": [("AO", "GPIO35"), ("VCC", "5V"), ("GND", "GND"), ("DO", "-")],
             "inline": {"AO": "cầu phân áp 2 × 10 kΩ"},
             "note": "AO ra tới 5V nên phải qua cầu phân áp, nhánh dưới về GND"},
        ],
    },
    "comfort": {
        "title": "comfort: phòng khách, phòng ngủ, ban công",
        "devices": [
            {"name": "Đèn trần (LED trắng)", "pins": [("Anode (chân dài)", "GPIO15"), ("Cathode", "GND")],
             "inline": {"Anode (chân dài)": "220 Ω"}},
            {"name": "Đèn ngủ (LED vàng)", "pins": [("Anode (chân dài)", "GPIO13"), ("Cathode", "GND")],
             "inline": {"Anode (chân dài)": "220 Ω"}},
            {"name": "Quạt qua module MOSFET LR7843", "pins": [("PWM", "GPIO16"), ("GND (phía tín hiệu)", "GND"),
                                                          ("+ (phía tải)", "5V"), ("- (phía tải)", "GND")],
             "note": "Dây dương của quạt vào +, dây âm vào LOAD"},
            {"name": "DHT22 (module 3 chân)", "pins": [("S (DATA)", "GPIO14"), ("V", "3V3"), ("G", "GND")]},
            {"name": "Quang trở (module LM393)", "pins": [("AO", "GPIO34"), ("VCC", "3V3"), ("GND", "GND"), ("DO", "-")],
             "note": "Cấp 3,3V để AO không vượt 3,3V"},
            {"name": "Cảm biến mưa", "pins": [("AO", "GPIO39"), ("VCC", "3V3"), ("GND", "GND"), ("DO", "-")],
             "note": "Cấp 3,3V để AO không vượt 3,3V"},
            {"name": "Servo giàn phơi SG90", "pins": [("Cam (tín hiệu)", "GPIO32"), ("Đỏ", "5V"), ("Nâu", "GND")],
             "note": "Tụ 1000 µF giữa 5V và GND tại cầu đấu"},
            {"name": "Nút cảm ứng TTP223", "pins": [("I/O", "GPIO19"), ("VCC", "3V3"), ("GND", "GND")]},
        ],
    },
}

COLORS = {"5V": "#d62728", "3V3": "#f28e2b", "GND": "#222222"}
SIGNAL = "#1f77b4"
RAIL_X = {"5V": 560, "3V3": 590, "GND": 620}
ESP_X0, ESP_X1 = 40, 230
DEV_X0, DEV_X1 = 680, 1080
ROW = 22
TOP = 175


def text(x, y, s, size=13, anchor="start", weight="normal", fill="#222", italic=False):
    style = ' font-style="italic"' if italic else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" '
            f'fill="{fill}"{style}>{escape(s)}</text>')


def line(x1, y1, x2, y2, color, width=2):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"/>'


def dot(x, y, color):
    return f'<circle cx="{x}" cy="{y}" r="3.5" fill="{color}"/>'


def draw(board: str) -> str:
    spec = BOARDS[board]
    parts: list[str] = []
    esp_rows: list[tuple[int, str]] = []
    y = TOP
    for dev in spec["devices"]:
        extra = 1 if dev.get("note") else 0
        h = ROW * (len(dev["pins"]) + 1 + extra) + 8
        parts.append(f'<rect x="{DEV_X0}" y="{y}" width="{DEV_X1 - DEV_X0}" height="{h}" rx="6" '
                     f'fill="#f7f7f7" stroke="#999"/>')
        parts.append(text(DEV_X0 + 14, y + 18, dev["name"], 14, weight="bold"))
        for i, (pin, to) in enumerate(dev["pins"]):
            py = y + 14 + ROW * (i + 1) - 4
            parts.append(text(DEV_X0 + 14, py + 4, pin, 12))
            parts.append(dot(DEV_X0, py, "#555"))
            if to in COLORS:
                rx = RAIL_X[to]
                parts.append(line(rx, py, DEV_X0, py, COLORS[to]))
                parts.append(dot(rx, py, COLORS[to]))
            elif to.startswith("GPIO"):
                parts.append(line(ESP_X1, py, DEV_X0, py, SIGNAL))
                esp_rows.append((py, to))
                inline = dev.get("inline", {}).get(pin)
                if inline:
                    w = 10 + 7 * len(inline)
                    x0 = 260
                    parts.append(f'<rect x="{x0}" y="{py - 10}" width="{w}" height="20" rx="3" fill="#fff" stroke="{SIGNAL}"/>')
                    parts.append(text(x0 + w / 2, py + 4, inline, 11, anchor="middle", fill=SIGNAL))
            else:
                parts.append(text(DEV_X0 + 150, py + 4, "để trống", 11, fill="#888", italic=True))
        ny = y + 14 + ROW * (len(dev["pins"]) + 1) - 4
        if dev.get("note"):
            parts.append(text(DEV_X0 + 14, ny, dev["note"], 11, fill="#555"))
        y += h + 12

    bottom = y
    parts.append(f'<rect x="{ESP_X0}" y="{TOP - 80}" width="{ESP_X1 - ESP_X0}" height="{bottom - TOP + 70}" rx="8" '
                 f'fill="#e8f0fb" stroke="#1f4e8c" stroke-width="2"/>')
    parts.append(text(ESP_X0 + 14, TOP - 56, f"ESP32 {board}", 16, weight="bold"))
    for py, gpio in esp_rows:
        parts.append(text(ESP_X1 - 8, py + 4, gpio, 13, anchor="end", weight="bold"))
        parts.append(dot(ESP_X1, py, SIGNAL))
    labels = {"5V": "5V adapter", "3V3": "3,3V của ESP32", "GND": "GND chung"}
    for name, x in RAIL_X.items():
        parts.append(line(x, 118, x, bottom - 10, COLORS[name], 3))
        parts.append(f'<text x="{x}" y="114" font-size="12" fill="{COLORS[name]}" font-weight="bold" '
                     f'transform="rotate(-35 {x} 114)">{escape(labels[name])}</text>')
    for name, yy in (("3V3", TOP - 30), ("GND", TOP - 10)):
        parts.append(text(ESP_X1 - 8, yy + 4, "3V3" if name == "3V3" else "GND", 13, anchor="end", weight="bold"))
        parts.append(line(ESP_X1, yy, RAIL_X[name], yy, COLORS[name]))
        parts.append(dot(RAIL_X[name], yy, COLORS[name]))

    width, height = DEV_X1 + 30, bottom + 80
    legend_y = bottom + 20
    legend = [
        text(40, legend_y, "Đường cắt nhau không có chấm tròn là không nối. Chấm tròn trên thanh nguồn là chỗ nối.", 12, fill="#444"),
        text(40, legend_y + 20, "GND của adapter 5V, của ESP32 và của mọi module nối chung.", 12, fill="#444"),
        text(40, legend_y + 40, "Board mở rộng: jumper 3.3/5V để ở 3,3V. Servo, relay, buzzer, MQ-2: "
                                "rút dây V khỏi đầu cắm 3 chân, nối riêng vào 5V adapter.", 12, fill="#444"),
    ]
    head = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
        f'font-family="Segoe UI, Helvetica, Arial, sans-serif">',
        f'<rect width="{width}" height="{height}" fill="#ffffff"/>',
        text(40, 34, f'Sơ đồ nối dây: {spec["title"]}', 20, weight="bold"),
        text(40, 56, "Đỏ: 5V   Cam: 3,3V   Đen: GND   Xanh: tín hiệu", 13, fill="#444"),
    ]
    return "\n".join(head + parts + legend + ["</svg>"]) + "\n"


def main() -> None:
    for board in BOARDS:
        path = OUT / f"wiring-{board}.svg"
        path.write_text(draw(board), encoding="utf-8")
        print(f"Đã ghi {path.relative_to(OUT.parent.parent)}")


if __name__ == "__main__":
    main()
