// Nhật ký nhà: lệnh, cảnh báo, chế độ, quẹt thẻ, luật chạy. Mới nhất trước, có lọc và xem trang cũ hơn.

import { useState } from "react";
import { api } from "../api.ts";
import { mergeEvents } from "../houseState.ts";
import { reportError } from "../notify.ts";
import type { HouseEvent } from "../shared.ts";

const FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "important", label: "Cảnh báo" },
  { id: "command", label: "Lệnh" },
  { id: "rule", label: "Luật" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

const PAGE = 100;

export function matches(e: HouseEvent, filter: Filter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "important":
      return e.severity !== "info";
    case "command":
      return e.kind === "command";
    case "rule":
      return e.kind === "rule" || e.kind === "rule-notify";
  }
}

export function EventLog({ live }: { live: HouseEvent[] }) {
  const [older, setOlder] = useState<HouseEvent[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [done, setDone] = useState(false);
  const events = mergeEvents(live, []).concat(older.filter((o) => !live.some((l) => l.id === o.id)));
  const shown = events.filter((e) => matches(e, filter));

  const loadMore = () => {
    const last = events[events.length - 1];
    api<HouseEvent[]>(`/api/events?limit=${PAGE}${last ? `&before=${last.id}` : ""}`)
      .then((page) => {
        setOlder((o) => [...o, ...page]);
        if (page.length < PAGE) setDone(true);
      })
      .catch(reportError);
  };

  return (
    <section className="card">
      <header className="row">
        <h2>Nhật ký</h2>
        <div className="segmented" role="group" aria-label="Lọc nhật ký">
          {FILTERS.map((f) => (
            <button key={f.id} className={f.id === filter ? "active" : ""} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </header>
      {shown.length === 0 && <p className="muted">Chưa có gì.</p>}
      <ol className="log">
        {shown.map((e) => (
          <li key={e.id} className={e.severity}>
            <time dateTime={e.at}>{new Date(e.at).toLocaleString("vi-VN")}</time>
            <span className={`dot ${e.severity}`} aria-label={e.severity === "info" ? "thông tin" : e.severity === "warning" ? "chú ý" : "nguy hiểm"} />
            <span>{e.message}</span>
          </li>
        ))}
      </ol>
      {!done && events.length > 0 && <button onClick={loadMore}>Xem cũ hơn</button>}
    </section>
  );
}
