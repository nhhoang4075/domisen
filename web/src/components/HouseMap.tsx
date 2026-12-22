import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { stateText, tapHint } from "../deviceText.ts";
import { boardOnline, type HouseView } from "../houseState.ts";
import { Icon } from "../icons.tsx";
import { MARKERS, ROOM_LAYOUT, roomOf, shortName } from "../layout.ts";
import { iconOf, lookIn, lookOf, type Look } from "../look.ts";
import { feedbackOf, pendingVersion, subscribePending } from "../pending.ts";
import { DEVICES, isReadOnly, type DeviceInfo } from "../shared.ts";
import { tipProps } from "../tip.tsx";
import { send } from "./DeviceCard.tsx";

export { lookOf, MARKERS };

export function tapCommand(device: DeviceInfo, state: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (isReadOnly(device.kind) || device.kind === "display") return null;
  if (device.kind === "position") {
    const positions = device.positions ?? [];
    const i = positions.indexOf(String(state?.position));
    return { position: positions[(i + 1) % positions.length] };
  }
  return { on: state?.on !== true };
}

const MARK_CLASS: Record<Look, string> = { idle: "", active: "act", warning: "warn", alarm: "bad", unknown: "unk" };

export function markerClass(device: DeviceInfo, look: Look): string {
  return look === "active" && device.id.endsWith("-light") ? "on" : MARK_CLASS[look];
}

interface Pill {
  x: number;
  y: number;
  w: number;
}

const SLIDE: Record<string, number> = { in: -24, out: 22 };
const DROPS = [405, 420, 433, 459, 472, 486];

export function markerStyle(device: DeviceInfo, state: Record<string, unknown> | undefined): CSSProperties {
  const level = typeof state?.level === "number" ? state.level : 100;
  return { "--spin": `${(60 / Math.max(level, 20)).toFixed(2)}s`, "--glow": (0.18 + (0.34 * level) / 100).toFixed(2) } as CSSProperties;
}

export function swipeKey(device: DeviceInfo, snapshot: { state: Record<string, unknown>; at: string } | undefined): string | undefined {
  const state = snapshot?.state;
  if (device.kind === "card-reader") return typeof state?.uid === "string" ? `${state.uid} ${snapshot?.at}` : undefined;
  if (device.kind === "display") return typeof state?.text === "string" ? state.text : undefined;
  if (device.id === "living/wall-button") return state?.pressed === true ? snapshot?.at : undefined;
  if (device.kind === "light-sensor") return typeof state?.dark === "boolean" ? String(state.dark) : undefined;
  return undefined;
}

const noMouseFocus = (e: React.MouseEvent) => e.preventDefault();

export function HouseMap({ view, selected = "living", onSelect = () => {} }: { view: HouseView; selected?: string; onSelect?: (room: string) => void }) {
  const labels = useRef<Record<string, SVGTextElement | null>>({});
  const [pill, setPill] = useState<Pill | null>(null);
  const seen = useRef<Record<string, string>>({});
  const pings = useRef<Record<string, string>>({});
  useLayoutEffect(() => {
    const measure = () => {
      const t = labels.current[selected];
      if (!t) return;
      const b = t.getBBox();
      const cy = b.y + b.height / 2;
      setPill({ x: b.x - 8, y: cy - 9, w: b.width + 16 });
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [selected]);

  useSyncExternalStore(subscribePending, pendingVersion, pendingVersion);
  const state = (id: string) => view.devices[id]?.state;
  const on = (id: string) => state(id)?.on === true;
  const gas = state("kitchen/gas")?.alarm === true;
  const doorOpen = state("entrance/door")?.position === "open";
  const windowOpen = state("bedroom/window")?.open === true;
  const raining = state("balcony/rain")?.raining === true;

  return (
    <svg className="house" viewBox="45 55 470 322" role="group" aria-label="Mặt bằng nhà, bấm vào thiết bị để điều khiển">
      {ROOM_LAYOUT.map((r) => {
        const lit = r.devices.some((id) => id.endsWith("-light") && on(id));
        const cls = ["room", r.outdoor ? "out" : "", lit ? "lit" : "", gas && r.id === "kitchen" ? "danger" : "", selected === r.id ? "sel" : ""].join(" ");
        return (
          <rect
            key={r.id}
            className={cls}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx={r.id === "entrance" ? 10 : 4}
            role="button"
            tabIndex={0}
            aria-label={`Chọn ${r.name}`}
            aria-pressed={selected === r.id}
            onMouseDown={noMouseFocus}
            onClick={() => onSelect(r.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(r.id))}
          />
        );
      })}
      <g>
        <rect className="wall" x="70" y="70" width="320" height="5" />
        <rect className="wall" x="70" y="305" width="320" height="5" />
        <rect className="wall" x="70" y="75" width="5" height="230" />
        <rect className="wall" x="385" y="75" width="5" height="230" />
        <rect className="wall" x="247" y="75" width="3" height="230" />
        <rect className="wall" x="250" y="180" width="135" height="3" />
      </g>
      <g>
        <rect className={`opening ${doorOpen ? "open" : ""}`} x="130" y="304" width="40" height="7" />
        <rect className={`opening ${windowOpen ? "open" : ""}`} x="335" y="69" width="50" height="7" />
        <rect className="opening" x="384" y="110" width="7" height="40" />
        <rect className="opening" x="246" y="130" width="5" height="30" />
        <rect className="opening" x="246" y="240" width="5" height="30" />
        <line className="rail" x1="410" y1="160" x2="482" y2="160" />
      </g>
      {raining && (
        <g className="rain" aria-hidden>
          {DROPS.map((x, i) => (
            <line key={x} x1={x} y1={84 + (i % 3) * 14} x2={x - 2} y2={93 + (i % 3) * 14} style={{ animationDelay: `-${((i * 0.17) % 0.8).toFixed(2)}s` }} />
          ))}
        </g>
      )}
      {pill && <rect className="pill-sel" x={pill.x} y={pill.y} width={pill.w} height={18} rx={9} fill="var(--accent-soft)" pointerEvents="none" />}
      {ROOM_LAYOUT.map((r) => {
        const entrance = r.id === "entrance";
        return (
          <text
            key={r.id}
            ref={(el) => void (labels.current[r.id] = el)}
            className={`rlabel ${selected === r.id ? "sel" : ""}`}
            x={entrance ? r.x + r.w - 30 : r.x + 16}
            y={entrance ? r.y + 30 : r.y + 18}
            textAnchor={entrance ? "end" : undefined}
          >
            {r.name}
          </text>
        );
      })}
      {DEVICES.map((d) => {
        const pos = MARKERS[d.id];
        if (!pos) return null;
        const s = state(d.id);
        const look = lookIn(d, view.devices);
        const command = tapCommand(d, s);
        const offline = !boardOnline(view, d.board);
        const snapshot = view.devices[d.id];
        const key = swipeKey(d, snapshot);
        if (snapshot) {
          const before = seen.current[d.id];
          if (key !== undefined && before !== undefined && key !== before) pings.current[d.id] = key;
          seen.current[d.id] = key ?? "";
        }
        const ping = pings.current[d.id];
        const slide = d.id === "balcony/clothesline" ? (SLIDE[String(s?.position)] ?? 0) : 0;
        const tap = () => {
          const room = roomOf(d.id);
          if (room) onSelect(room);
          if (command && !offline) send(d.id, command);
        };
        return (
          <g
            key={d.id}
            className={`mk ${markerClass(d, look)} ${command ? "" : "ro"} ${offline ? "off" : ""} ${feedbackOf(d.id) ?? ""}`}
            style={markerStyle(d, s)}
            transform={`translate(${pos[0]} ${pos[1]})`}
            role="button"
            tabIndex={0}
            aria-label={`${d.number}. ${d.label}: ${stateText(d, s)}`}
            onMouseDown={noMouseFocus}
            onClick={tap}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), tap())}
            {...tipProps(() => (
              <>
                <b>{shortName(d.id, d.label)}</b>
                <span>{offline ? "Bo mạch mất kết nối" : s ? stateText(d, s).replace(/^./, (c) => c.toUpperCase()) : "Chưa có dữ liệu"}</span>
                <em>{offline ? "Không điều khiển được" : tapHint(d, s)}</em>
              </>
            ))}
          >
            <g className="slide" style={{ transform: `translateX(${slide}px)` }}>
              {d.id.endsWith("-light") && <circle className="halo" r={28} />}
              <circle r={17} fill="transparent" />
              <g className="fx">
                <circle className="wave" r={13} />
                <circle className="bg" r={13} />
                {ping && <circle key={`flash ${ping}`} className="flash" r={13} />}
                <g key={ping} className={ping ? "ping" : undefined}>
                  <Icon name={iconOf(d.id, s)} x={-8} y={-8} size={16} />
                </g>
              </g>
              <circle className="ring" r={17} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
