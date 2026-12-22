import { useState } from "react";
import { api } from "../api.ts";
import { actorIp, csvFileName, downloadText, eventsToCsv } from "../csv.ts";
import { mergeEvents } from "../houseState.ts";
import { Icon } from "../icons.tsx";
import { notify, reportError } from "../notify.ts";
import type { HouseEvent } from "../shared.ts";
import { PageHead, Panel, Seg } from "../ui.tsx";
import { hhmm } from "./Happening.tsx";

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
      return e.kind === "command" || e.kind === "admin";
    case "rule":
      return e.kind === "rule" || e.kind === "rule-notify";
  }
}

export function iconOf(e: HouseEvent): string {
  if (e.kind.startsWith("node")) return "wifioff";
  if (e.kind === "command" || e.kind === "admin") return "sliders";
  if (e.kind.startsWith("rule")) return "rules";
  if (e.kind === "card") return "card";
  return e.severity === "info" ? "check" : "bell";
}

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  return diff === 0 ? "Hôm nay" : diff === 1 ? "Hôm qua" : `${d.getDate()}/${d.getMonth() + 1}`;
}

export function EventLog({ live }: { live: HouseEvent[] }) {
  const [older, setOlder] = useState<HouseEvent[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [done, setDone] = useState(false);
  const [shownIp, setShownIp] = useState<number | undefined>();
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
  const exportCsv = () => {
    downloadText(csvFileName(), eventsToCsv(shown));
    notify(`Đã xuất ${shown.length} dòng`);
  };

  const days: { label: string; items: HouseEvent[] }[] = [];
  for (const e of shown) {
    const label = dayLabel(e.at);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(e);
    else days.push({ label, items: [e] });
  }

  return (
    <div className="narrow">
      <PageHead title="Nhật ký" sub="Lệnh, cảnh báo, chế độ và thẻ quẹt trong nhà.">
        <div className="headtools">
          <Seg value={filter} label="Lọc nhật ký" options={FILTERS.map((f) => ({ id: f.id, label: f.label }))} onChange={setFilter} />
          <button type="button" className="btn ghost sm" disabled={shown.length === 0} onClick={exportCsv}>
            <Icon name="download" size={14} />
            Xuất CSV
          </button>
        </div>
      </PageHead>
      <Panel>
        {shown.length === 0 && <p className="sub empty">Chưa có mục nào khớp.</p>}
        {days.map((d) => (
          <div key={d.label}>
            <p className="eyebrow day">{d.label}</p>
            <ol className="events">
              {d.items.map((e) => (
                <li key={e.id} className={`ev ${e.severity}`}>
                  <time dateTime={e.at}>{hhmm(e.at)}</time>
                  <span className={`chipic ${e.severity === "alarm" ? "bad" : e.severity === "warning" ? "warn" : ""}`}>
                    <Icon name={iconOf(e)} size={14} />
                  </span>
                  <span className="m">
                    {actorIp(e) && !e.message.includes(actorIp(e)) ? (
                      <button type="button" className="who" aria-expanded={shownIp === e.id} onClick={() => setShownIp(shownIp === e.id ? undefined : e.id)}>
                        {e.message}
                      </button>
                    ) : (
                      e.message
                    )}
                    {shownIp === e.id && <small className="ip">IP {actorIp(e)}</small>}
                    <span className="sr-only">{e.severity === "info" ? "" : e.severity === "warning" ? " (chú ý)" : " (nguy hiểm)"}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
        {!done && events.length > 0 && (
          <button type="button" className="btn ghost older" onClick={loadMore}>
            Xem cũ hơn
          </button>
        )}
      </Panel>
    </div>
  );
}
