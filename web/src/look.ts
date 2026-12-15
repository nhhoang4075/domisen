// Vẻ ngoài của thiết bị theo state, dùng chung cho mặt bằng và danh sách.

import type { DeviceInfo } from "./shared.ts";

export type Look = "idle" | "active" | "alarm" | "unknown";

/** Thiết bị đang "chạy" (sáng màu) hay báo nguy hiểm (đỏ). */
export function lookOf(device: DeviceInfo, state: Record<string, unknown> | undefined): Look {
  if (!state) return "unknown";
  switch (device.kind) {
    case "gas":
      return state.alarm === true ? "alarm" : "idle";
    case "switch":
      if (device.id === "house/alarm") return state.on === true ? "alarm" : "idle";
      return state.on === true ? "active" : "idle";
    case "dimmer":
    case "color-light":
      return state.on === true ? "active" : "idle";
    case "position":
      return state.position === "open" || state.position === "out" ? "active" : "idle";
    case "binary":
      return state[device.field ?? ""] === true ? "active" : "idle";
    case "light-sensor":
      return state.dark === true ? "active" : "idle";
    default:
      return "idle";
  }
}
