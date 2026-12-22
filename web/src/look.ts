import type { DeviceInfo } from "./shared.ts";

export type Look = "idle" | "active" | "warning" | "alarm" | "unknown";

export function lookOf(device: DeviceInfo, state: Record<string, unknown> | undefined): Look {
  if (!state) return "unknown";
  switch (device.kind) {
    case "gas":
      return state.alarm === true ? "alarm" : "idle";
    case "switch":
      if (device.id === "house/alarm") return state.on === true ? "alarm" : "idle";
      return state.on === true ? "active" : "idle";
    case "dimmer":
      return state.on === true ? "active" : "idle";
    case "position":
      return state.position === "open" || state.position === "out" ? "active" : "idle";
    case "binary":
      if (state[device.field ?? ""] !== true) return "idle";
      return device.field === "open" ? "warning" : "active";
    case "light-sensor":
      return state.dark === true ? "active" : "idle";
    default:
      return "idle";
  }
}

export function iconOf(deviceId: string, state: Record<string, unknown> | undefined): string {
  if (deviceId === "entrance/door" && state?.position === "open") return "entrance/door-open";
  if (deviceId === "living/light-sensor" && state?.dark === true) return "moon";
  return deviceId;
}

type Devices = Record<string, { state: Record<string, unknown> } | undefined>;

export const clotheslineWet = (devices: Devices): boolean =>
  devices["balcony/clothesline"]?.state.position === "out" && devices["balcony/rain"]?.state.raining === true;

export const WET_NOTE = "Đang mưa, đồ phơi sẽ bị ướt";

export function lookIn(device: DeviceInfo, devices: Devices): Look {
  const look = lookOf(device, devices[device.id]?.state);
  return device.id === "balcony/clothesline" && clotheslineWet(devices) ? "warning" : look;
}
