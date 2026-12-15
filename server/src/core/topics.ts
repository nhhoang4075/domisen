// Một tên, một nguồn: mọi chuỗi topic "domisen/..." của server chỉ được ghép ở file này
// (giống protocol/Topics.h của firmware). Hợp đồng nằm ở docs/mqtt-topics.md.

export const PREFIX = "domisen";

/** Server nghe toàn bộ cây topic của dự án. */
export const ALL = `${PREFIX}/#`;

export const MODE_SET = `${PREFIX}/mode/set`;
export const MODE_STATE = `${PREFIX}/mode/state`;

export const stateTopic = (deviceId: string) => `${PREFIX}/${deviceId}/state`;
export const cmdTopic = (deviceId: string) => `${PREFIX}/${deviceId}/cmd`;
export const errorTopic = (deviceId: string) => `${PREFIX}/${deviceId}/error`;
export const nodeStatusTopic = (board: string) => `${PREFIX}/node/${board}/status`;

export type ParsedTopic =
  | { kind: "device"; deviceId: string; channel: "state" | "cmd" | "error" }
  | { kind: "node"; board: string; channel: "status" | "uptime" | "ping" | "pong" }
  | { kind: "mode"; channel: "set" | "state" };

const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Tách topic thành loại và tên. Topic lạ (sai dạng, ngoài dự án) trả về null. */
export function parseTopic(topic: string): ParsedTopic | null {
  const parts = topic.split("/");
  if (parts[0] !== PREFIX) return null;

  if (parts.length === 3 && parts[1] === "mode") {
    if (parts[2] === "set" || parts[2] === "state") return { kind: "mode", channel: parts[2] };
    return null;
  }

  if (parts.length !== 4) return null;
  const [, a, b, channel] = parts as [string, string, string, string];
  if (!SEGMENT.test(a) || !SEGMENT.test(b)) return null;

  if (a === "node") {
    if (channel === "status" || channel === "uptime" || channel === "ping" || channel === "pong") {
      return { kind: "node", board: b, channel };
    }
    return null;
  }
  if (channel === "state" || channel === "cmd" || channel === "error") {
    return { kind: "device", deviceId: `${a}/${b}`, channel };
  }
  return null;
}
