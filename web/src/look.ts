// Vẻ ngoài của thiết bị theo state, dùng chung cho mặt bằng và danh sách.

import type { DeviceInfo } from "./shared.ts";

export type Look = "idle" | "active" | "warning" | "alarm" | "unknown";

/** Thiết bị đang "chạy" (xanh), cần chú ý (cam) hay báo nguy hiểm (đỏ). */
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
      // Cửa sổ đang mở là điều cần chú ý (Vắng nhà thì còn báo trộm), không phải "đang chạy".
      return device.field === "open" ? "warning" : "active";
    case "light-sensor":
      return state.dark === true ? "active" : "idle";
    default:
      return "idle";
  }
}
