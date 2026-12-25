import { boardOnline, type HouseView } from "../houseState.ts";
import { Icon } from "../icons.tsx";
import { post } from "../api.ts";
import { setMode } from "../mode.ts";
import { reportError } from "../notify.ts";
import type { Alert, HouseEvent } from "../shared.ts";
import { Panel } from "../ui.tsx";
import { PAGES } from "../pages.ts";
import { go } from "../route.ts";

export const RECENT_EVENTS = 4;

const BOARDS: { id: string; label: string }[] = [
  { id: "guard", label: "An ninh" },
  { id: "comfort", label: "Tiện nghi" },
];

export interface Summary {
  tone: "good" | "warning" | "alarm";
  text: string;
  since?: string;
}

export function summaryLine(view: HouseView): Summary {
  const offline = BOARDS.filter((b) => !boardOnline(view, b.id));
  const lost = offline.length > 0 ? `Bo mạch ${offline.map((b) => b.label.toLowerCase()).join(", ")} mất kết nối` : "";
  const alarm = view.alerts.find((a) => a.severity === "alarm");
  if (alarm) return { tone: "alarm", text: (alarm.id.startsWith("node:") && lost) || alarm.message, since: alarm.since };
  if (lost) return { tone: "warning", text: lost };
  const warning = view.alerts[0];
  if (warning) return { tone: "warning", text: warning.message, since: warning.since };
  return { tone: "good", text: "Mọi thứ bình thường" };
}

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });

export function StatusPill({ view }: { view: HouseView }) {
  const line = summaryLine(view);
  return (
    <span className={`pill ${line.tone === "alarm" ? "alarm" : line.tone === "warning" ? "warn" : ""}`} role="status">
      <i className="dot" aria-hidden />
      {line.text}
      {line.since && <span className="mono">từ {hhmm(line.since)}</span>}
    </span>
  );
}

export function AlertActions({ alerts }: { alerts: Alert[] }) {
  return (
    <>
      {alerts.some((a) => a.id === "intrusion") && (
        <button className="btn ink sm" onClick={() => setMode("home", "away")}>
          Tôi đã về, tắt báo động
        </button>
      )}
      {alerts.some((a) => a.id === "gas-demo") && (
        <button className="btn ink sm" onClick={() => post("/api/demo/gas", { on: false }).catch(reportError)}>
          Dừng giả lập
        </button>
      )}
    </>
  );
}

export interface Arrival {
  name: string;
  at: string;
}

export const personOf = (cardName: string) => cardName.replace(/^Thẻ( của)?\s+/i, "").trim() || cardName;

export function lastArrival(events: HouseEvent[]): Arrival | null {
  for (const e of events) {
    if (e.kind !== "card" || e.severity !== "info") continue;
    const data = e.data as { name?: unknown } | null;
    const name = typeof data?.name === "string" ? data.name : /"(.+)"/.exec(e.message)?.[1];
    if (name) return { name: personOf(name), at: e.at };
  }
  return null;
}

export function arrivalTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? hhmm(iso) : `${hhmm(iso)} ${d.getDate()}/${d.getMonth() + 1}`;
}

export function Chips({ view }: { view: HouseView }) {
  const climate = view.devices["living/climate"]?.state;
  const arrival = lastArrival(view.events);
  return (
    <span className="chips">
      {arrival && (
        <span className="chip" title="Lần quẹt thẻ gần nhất">
          <Icon name="card" size={16} />
          {arrival.name} về lúc {arrivalTime(arrival.at)}
        </span>
      )}
      {typeof climate?.temp === "number" && (
        <span className="chip" title="Nhiệt độ">
          <Icon name="living/climate" size={16} />
          {climate.temp}°C
        </span>
      )}
      {typeof climate?.humidity === "number" && (
        <span className="chip" title="Độ ẩm">
          <Icon name="drop" size={16} />
          {climate.humidity}%
        </span>
      )}
    </span>
  );
}

export function Happening({ view }: { view: HouseView }) {
  const recent = view.events.slice(0, RECENT_EVENTS);
  return (
    <Panel title="Gần đây">
      {recent.length === 0 && <p className="sub">Chưa có gì.</p>}
      {recent.length > 0 && (
        <ol className="log">
          {recent.map((e) => (
            <li key={e.id} className="l">
              <time dateTime={e.at}>{hhmm(e.at)}</time>
              <span className={e.severity === "info" ? "" : "warn"}>{e.message}</span>
            </li>
          ))}
        </ol>
      )}
      <a className="btn soft block" href={PAGES.log} onClick={go}>
        Mở nhật ký
        <Icon name="arrow" size={16} />
      </a>
    </Panel>
  );
}
