// Mặt bằng nhà bấm được. Bấm phòng để xem thiết bị của phòng ở bảng bên cạnh; bấm đèn, quạt, còi để bật tắt,
// bấm cửa, giàn phơi để đổi vị trí. Cảm biến chỉ cho xem. Bố cục: layout.ts.

import { useLayoutEffect, useRef, useState } from "react";
import { stateText, tapHint } from "../deviceText.ts";
import { boardOnline, type HouseView } from "../houseState.ts";
import { Icon } from "../icons.tsx";
import { MARKERS, ROOM_LAYOUT, roomOf, shortName } from "../layout.ts";
import { lookIn, lookOf, type Look } from "../look.ts";
import { DEVICES, isReadOnly, type DeviceInfo } from "../shared.ts";
import { tipProps } from "../tip.tsx";
import { send } from "./DeviceCard.tsx";

export { lookOf, MARKERS };

/** Lệnh khi bấm vào thiết bị trên mặt bằng; cảm biến thì không có. */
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

/** Lớp màu của biểu tượng: đèn sáng màu hổ phách, thiết bị khác đang chạy màu xanh. */
export function markerClass(device: DeviceInfo, look: Look): string {
  return look === "active" && device.id.endsWith("-light") ? "on" : MARK_CLASS[look];
}

interface Pill {
  x: number;
  y: number;
  w: number;
  cx: number;
  cy: number;
}

/** Bấm chuột hay chạm không nhận tiêu điểm (trình duyệt sẽ vẽ vòng xanh mặc định quanh thiết bị); Tab bằng bàn phím thì vẫn có. */
const noMouseFocus = (e: React.MouseEvent) => e.preventDefault();

export function HouseMap({ view, selected = "living", onSelect = () => {} }: { view: HouseView; selected?: string; onSelect?: (room: string) => void }) {
  const labels = useRef<Record<string, SVGTextElement | null>>({});
  const [pill, setPill] = useState<Pill | null>(null);
  // Nhãn phòng đang chọn có viên thuốc xanh ôm sát chữ, chấm ở sau chữ. Đo chữ thật vì mỗi phông một độ rộng.
  useLayoutEffect(() => {
    const measure = () => {
      const t = labels.current[selected];
      if (!t) return;
      const b = t.getBBox();
      const cy = b.y + b.height / 2;
      setPill({ x: b.x - 8, y: cy - 9, w: b.width + 28.6, cx: b.x + b.width + 9, cy });
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [selected]);

  const state = (id: string) => view.devices[id]?.state;
  const on = (id: string) => state(id)?.on === true;
  const gas = state("kitchen/gas")?.alarm === true;
  const doorOpen = state("entrance/door")?.position === "open";
  const windowOpen = state("bedroom/window")?.open === true;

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
      </g>
      {pill && <rect className="pill-sel" x={pill.x} y={pill.y} width={pill.w} height={18} rx={9} fill="var(--accent-soft)" pointerEvents="none" />}
      {pill && <circle className="pill-dot" cx={pill.cx} cy={pill.cy} r={2.8} fill="var(--accent)" pointerEvents="none" />}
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
        const tap = () => {
          const room = roomOf(d.id);
          if (room) onSelect(room);
          if (command && !offline) send(d.id, command);
        };
        return (
          <g
            key={d.id}
            className={`mk ${markerClass(d, look)} ${command ? "" : "ro"} ${offline ? "off" : ""}`}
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
            <circle r={17} fill="transparent" />
            <circle className="bg" r={13} />
            <Icon name={d.id} x={-8} y={-8} size={16} />
          </g>
        );
      })}
    </svg>
  );
}
