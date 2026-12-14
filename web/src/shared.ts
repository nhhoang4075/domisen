// Web dùng lại danh sách thiết bị, cách kiểm tra lệnh và kiểu dữ liệu của server (cùng một nguồn, không chép lại).
// Các file này thuần TypeScript, không đụng tới Bun hay PostgreSQL, nên chạy được trên trình duyệt.

export { DEVICES, ROOMS, findDevice, isReadOnly, type DeviceInfo, type DeviceKind } from "../../server/src/core/devices.ts";
export { checkCommand, type Command } from "../../server/src/core/commands.ts";
export { positionLabel } from "../../server/src/core/describe.ts";
export type {
  Alert,
  ClimatePoint,
  DeviceSnapshot,
  HouseEvent,
  NodeSnapshot,
  ServerMessage,
  Severity,
  Snapshot,
} from "../../server/src/core/types.ts";
