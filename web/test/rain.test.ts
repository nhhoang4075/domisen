import { afterEach, expect, test } from "bun:test";
import { isRaining, setRaining, trackRain } from "../src/rain.ts";
import type { ServerMessage } from "../src/shared.ts";

afterEach(() => setRaining(false));

const snapshot = (raining: boolean): ServerMessage => ({ type: "snapshot", devices: { "balcony/rain": { state: { raining }, at: "t" } }, nodes: {}, alerts: [], mode: "home" }) as ServerMessage;

test("follows the rain sensor from the snapshot and from updates", () => {
  expect(isRaining()).toBe(false);
  trackRain(snapshot(true));
  expect(isRaining()).toBe(true);
  trackRain({ type: "device", deviceId: "balcony/rain", state: { raining: false }, at: "t" });
  expect(isRaining()).toBe(false);
  trackRain({ type: "device", deviceId: "balcony/rain", state: { raining: true }, at: "t" });
  expect(isRaining()).toBe(true);
});

test("other devices change nothing; no rain sensor means not raining", () => {
  setRaining(true);
  trackRain({ type: "device", deviceId: "living/fan", state: { on: true }, at: "t" });
  expect(isRaining()).toBe(true);
  trackRain({ type: "snapshot", devices: {}, nodes: {}, alerts: [], mode: "home" } as ServerMessage);
  expect(isRaining()).toBe(false);
});
