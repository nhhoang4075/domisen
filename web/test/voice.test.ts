import { describe, expect, test } from "bun:test";
import { parseVoice } from "../src/voice.ts";

describe("hiểu câu lệnh nói", () => {
  test.each([
    ["Bật đèn trần", { kind: "command", deviceId: "living/ceiling-light", command: { on: true } }],
    ["mở đèn phòng khách", { kind: "command", deviceId: "living/ceiling-light", command: { on: true } }],
    ["tắt đèn ngủ.", { kind: "command", deviceId: "bedroom/night-light", command: { on: false } }],
    ["đèn ngủ 30 phần trăm", { kind: "command", deviceId: "bedroom/night-light", command: { on: true, level: 30 } }],
    ["quạt 60%", { kind: "command", deviceId: "living/fan", command: { on: true, level: 60 } }],
    ["bật quạt hút", { kind: "command", deviceId: "kitchen/exhaust-fan", command: { on: true } }],
    ["mở cửa", { kind: "command", deviceId: "entrance/door", command: { position: "open" } }],
    ["đóng cửa chính", { kind: "command", deviceId: "entrance/door", command: { position: "closed" } }],
    ["đóng rèm", null],
    ["thu giàn phơi", { kind: "command", deviceId: "balcony/clothesline", command: { position: "in" } }],
    ["đưa giàn phơi ra", { kind: "command", deviceId: "balcony/clothesline", command: { position: "out" } }],
    ["giàn phơi", null],
    ["chế độ đi ngủ", { kind: "mode", mode: "sleep" }],
    ["tôi về nhà rồi", { kind: "mode", mode: "home" }],
    ["chế độ tiếp khách", { kind: "mode", mode: "guest" }],
    ["vắng nhà", { kind: "mode", mode: "away" }],
    ["mở cửa sổ", null],
    ["hôm nay trời đẹp", null],
    ["", null],
  ])("%p", (text, intent) => {
    expect(parseVoice(text)).toEqual(intent as never);
  });
});
