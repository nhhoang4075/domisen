// Dựng HTML của các ô thiết bị (không cần trình duyệt) để chắc mọi loại thiết bị hiện được, kể cả khi thiếu số đo.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { DeviceCard } from "../src/components/DeviceCard.tsx";
import { DEVICES } from "../src/shared.ts";

const SAMPLE: Record<string, Record<string, unknown>> = {
  dimmer: { on: true, level: 60 },
  switch: { on: false },
  position: { position: "open" },
  display: { text: "Xin chào\nquý khách" },
  climate: { temp: 29.5, humidity: null },
  gas: { ppm_raw: 3000, alarm: true },
  "light-sensor": { light_raw: 3500, dark: true },
  "card-reader": { uid: "A3F2197C" },
};

describe("ô thiết bị", () => {
  test.each(DEVICES.map((d) => [d.id, d] as const))("%s: có số đo, chưa có số đo, board mất kết nối", (_id, device) => {
    const state = device.kind === "binary" ? { [device.field!]: true } : SAMPLE[device.kind]!;
    const html = renderToString(<DeviceCard device={device} snapshot={{ state, at: "t" }} online />);
    expect(html).toContain(`aria-label="${device.label}"`);
    expect(renderToString(<DeviceCard device={device} snapshot={undefined} online />)).toContain("Chưa có dữ liệu");
    expect(renderToString(<DeviceCard device={device} snapshot={{ state, at: "t" }} online={false} />)).toContain("Không có tín hiệu");
  });

  test("cảm biến lỗi (null) hiện chữ lỗi, gas hiện cảnh báo", () => {
    const climate = DEVICES.find((d) => d.id === "living/climate")!;
    expect(renderToString(<DeviceCard device={climate} snapshot={{ state: SAMPLE.climate!, at: "t" }} online />)).toContain("lỗi cảm biến");
    const gas = DEVICES.find((d) => d.id === "kitchen/gas")!;
    expect(renderToString(<DeviceCard device={gas} snapshot={{ state: SAMPLE.gas!, at: "t" }} online />)).toContain("Có gas");
  });
});

describe("cảm biến mưa", () => {
  const rain = DEVICES.find((d) => d.id === "balcony/rain")!;

  test("hiện số đo cùng nhãn mưa, không chỉ nhãn", () => {
    const html = renderToString(<DeviceCard device={rain} snapshot={{ state: { rain_raw: 1999, raining: true }, at: "t" }} online />);
    expect(html).toContain("1999");
    expect(html).toContain("đang mưa");
    const dry = renderToString(<DeviceCard device={rain} snapshot={{ state: { rain_raw: 4095, raining: false }, at: "t" }} online />);
    expect(dry).toContain("4095");
    expect(dry).toContain("không mưa");
  });

  test("board cũ chưa gửi số đo thì vẫn hiện nhãn", () => {
    const html = renderToString(<DeviceCard device={rain} snapshot={{ state: { raining: false }, at: "t" }} online />);
    expect(html).toContain("Không mưa");
  });
});
