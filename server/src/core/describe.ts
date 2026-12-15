// Câu tiếng Việt ngắn cho nhật ký: lệnh nào, thiết bị nào đổi ra sao.

import type { DeviceInfo } from "./devices.ts";
import type { Command } from "./commands.ts";

const POSITION_LABELS: Record<string, string> = {
  open: "mở",
  closed: "đóng",
  in: "thu vào",
  out: "đưa ra",
};

export function positionLabel(position: string): string {
  return POSITION_LABELS[position] ?? position;
}

/** Ví dụ "bật 80%", "tắt", "mở", "màu #FF0000", "hiện chữ: Xin chào". */
export function describeCommand(device: DeviceInfo, command: Command): string {
  const parts: string[] = [];
  if (typeof command.position === "string") parts.push(positionLabel(command.position));
  if (typeof command.text === "string") parts.push(command.text ? `hiện chữ: ${command.text.replace(/\n/g, " / ")}` : "xóa màn hình");
  if (command.on === true) parts.push("bật");
  if (command.on === false) parts.push("tắt");
  if (typeof command.color === "string") parts.push(`màu ${command.color}`);
  if (typeof command.level === "number") {
    parts.push(command.on === undefined && command.level === 0 ? "tắt (mức 0)" : `mức ${command.level}%`);
  }
  return `${device.label}: ${parts.join(", ") || JSON.stringify(command)}`;
}
