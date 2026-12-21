// Tình trạng từng bo mạch: đang chạy hay mất kết nối, chạy được bao lâu, lần cuối thấy lúc nào.

import { useEffect, useState } from "react";
import { BOARD_LABELS, formatAgo, formatDuration } from "../boards.ts";
import type { HouseView } from "../houseState.ts";
import { Panel, Row, Tag, type TagTone } from "../ui.tsx";

export function BoardsPanel({ view }: { view: HouseView }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Panel title="Bo mạch">
      {Object.entries(BOARD_LABELS).map(([board, label]) => {
        const node = view.nodes[board];
        const status = node?.status ?? "unknown";
        const silent = view.alerts.some((a) => a.id === `node-silent:${board}`);
        const text = silent ? "Im lặng, có thể đã treo" : status === "online" ? "Đang chạy" : status === "offline" ? "Mất kết nối" : "Chưa có tin";
        const tone: TagTone = silent ? "warn" : status === "online" ? "ok" : status === "offline" ? "bad" : "";
        const sub = status === "online" && node?.uptime != null ? `Chạy ${formatDuration(node.uptime)}` : `Lần cuối thấy ${formatAgo(node?.lastSeen ?? null, now)}`;
        return (
          <Row key={board} icon={tone === "ok" ? "check" : "wifioff"} tone={tone === "" ? undefined : tone} name={label} sub={sub}>
            <Tag tone={tone}>{text}</Tag>
          </Row>
        );
      })}
    </Panel>
  );
}
