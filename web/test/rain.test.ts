import { afterEach, expect, test } from "bun:test";
import { isRaining, setRaining, trackRain } from "../src/rain.ts";
import type { ServerMessage } from "../src/shared.ts";

afterEach(() => setRaining(false));

const snapshot = (raining: boolean): ServerMessage => ({ type: "snapshot", devices: { "balcony/rain": { state: { raining }, at: "t" } }, nodes: {}, alerts: [], mode: "home" }) as ServerMessage;

test("theo dõi cảm biến mưa từ ảnh chụp lúc nối và từ tin đổi trạng thái", () => {
  expect(isRaining()).toBe(false);
  trackRain(snapshot(true));
  expect(isRaining()).toBe(true);
  trackRain({ type: "device", deviceId: "balcony/rain", state: { raining: false }, at: "t" });
  expect(isRaining()).toBe(false);
  trackRain({ type: "device", deviceId: "balcony/rain", state: { raining: true }, at: "t" });
  expect(isRaining()).toBe(true);
});

test("thiết bị khác không làm đổi, ảnh chụp không có cảm biến mưa thì coi như không mưa", () => {
  setRaining(true);
  trackRain({ type: "device", deviceId: "living/fan", state: { on: true }, at: "t" });
  expect(isRaining()).toBe(true);
  trackRain({ type: "snapshot", devices: {}, nodes: {}, alerts: [], mode: "home" } as ServerMessage);
  expect(isRaining()).toBe(false);
});
