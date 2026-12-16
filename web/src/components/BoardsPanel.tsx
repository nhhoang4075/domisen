// Tình trạng từng board: đang chạy hay mất kết nối, chạy được bao lâu, lần cuối thấy lúc nào.

import { useEffect, useState } from "react";
import { BOARD_LABELS, formatAgo, formatDuration } from "../boards.ts";
import type { HouseView } from "../houseState.ts";

export function BoardsPanel({ view }: { view: HouseView }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="card boards-panel">
      <h2>Tình trạng board</h2>
      <ul>
        {Object.entries(BOARD_LABELS).map(([board, label]) => {
          const node = view.nodes[board];
          const status = node?.status ?? "unknown";
          const silent = view.alerts.some((a) => a.id === `node-silent:${board}`);
          const text = silent ? "Im lặng, có thể đã treo" : status === "online" ? "Đang chạy" : status === "offline" ? "Mất kết nối" : "Chưa có tin";
          const tone = silent ? "warning" : status === "online" ? "good" : status === "offline" ? "alarm" : "muted";
          return (
            <li key={board}>
              <strong>Board {label.toLowerCase()}</strong>
              <span className={`badge ${tone}`}>{text}</span>
              <span className="muted">
                {status === "online" && node?.uptime != null && `Chạy được ${formatDuration(node.uptime)}. `}
                Lần cuối thấy: {formatAgo(node?.lastSeen ?? null, now)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
