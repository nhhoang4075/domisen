// Mặt bằng nhà bấm được. Vị trí thiết bị lấy từ bản vẽ mặt bằng trong docs/plan/ke-hoach.html (đơn vị mm).
// Bấm đèn, quạt, còi để bật tắt; bấm cửa, giàn phơi để đổi vị trí. Cảm biến chỉ hiện trạng thái.

import { useState } from "react";
import { boardOnline, type HouseView } from "../houseState.ts";
import { DEVICES, isReadOnly, positionLabel, type DeviceInfo } from "../shared.ts";
import { Icon } from "../icons.tsx";
import { lookOf } from "../look.ts";
import { BINARY_LABELS, send } from "./DeviceCard.tsx";

export { lookOf };

/** Tâm biểu tượng thiết bị trên bản vẽ. */
export const MARKERS: Record<string, [number, number]> = {
  "living/ceiling-light": [160, 140],
  "bedroom/night-light": [340, 130],
  "living/fan": [200, 180],
  "living/climate": [75, 120],
  "living/light-sensor": [65, 220],
  "entrance/door": [130, 295],
  "entrance/display": [210, 335],
  "kitchen/exhaust-fan": [360, 305],
  "house/alarm": [280, 305],
  "entrance/card-reader": [100, 305],
  "bedroom/window": [345, 75],
  "kitchen/gas": [320, 305],
  "balcony/rain": [430, 90],
  "balcony/clothesline": [400, 160],
  "living/wall-button": [185, 305],
};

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

function summary(device: DeviceInfo, state: Record<string, unknown> | undefined): string {
  if (!state) return "chưa có dữ liệu";
  switch (device.kind) {
    case "dimmer":
      return state.on === true ? `bật ${state.level ?? ""}%` : "tắt";
    case "switch":
      return state.on === true ? "bật" : "tắt";
    case "position":
      return positionLabel(String(state.position));
    case "climate":
      return `${state.temp ?? "?"}°C, ${state.humidity ?? "?"}%`;
    case "gas":
      return state.alarm === true ? "CÓ GAS" : "bình thường";
    case "light-sensor":
      return state.dark === true ? "trời tối" : "trời sáng";
    case "binary":
{
      const field = device.field ?? "";
      const labels = BINARY_LABELS[field];
      return labels ? labels[state[field] === true ? 0 : 1] : state[field] === true ? "có" : "không";
    }
    case "display":
      return String(state.text ?? "").replace(/\n/g, " / ");
    case "card-reader":
      return typeof state.uid === "string" ? `thẻ ${state.uid}` : "chưa quẹt";
  }
}

export function HouseMap({ view }: { view: HouseView }) {
  const [focus, setFocus] = useState<string | undefined>();
  // Rê chuột hoặc chạm vào biểu tượng thì dòng chú thích dưới bản vẽ đọc tên và trạng thái của nó.
  const [hover, setHover] = useState<string | undefined>();
  const focused = DEVICES.find((d) => d.id === (hover ?? focus));
  const temp = view.devices["living/climate"]?.state.temp;
  const tap = (device: DeviceInfo) => {
    setFocus(device.id);
    const command = tapCommand(device, view.devices[device.id]?.state);
    if (command && boardOnline(view, device.board)) send(device.id, command);
  };

  const lit = (...ids: string[]) => ids.some((id) => view.devices[id]?.state.on === true);
  return (
    <section className="card map-card">
      <h2>Mặt bằng nhà</h2>
      <svg className="house-map" viewBox="48 55 417 310" role="group" aria-label="Mặt bằng nhà, bấm vào thiết bị để điều khiển">
        <rect x="70" y="70" width="320" height="240" className="floor" />
        {/* Phòng có đèn đang bật thì nền ấm lên. */}
        {lit("living/ceiling-light") && <rect x="75" y="75" width="172" height="230" className="lit" />}
        {lit("bedroom/night-light") && <rect x="250" y="75" width="135" height="105" className="lit" />}
        <rect x="390" y="70" width="60" height="110" className="balcony" />
        <g className="walls">
          <rect x="70" y="70" width="320" height="5" />
          <rect x="70" y="305" width="320" height="5" />
          <rect x="70" y="75" width="5" height="230" />
          <rect x="385" y="75" width="5" height="230" />
          <rect x="247" y="75" width="3" height="230" />
          <rect x="250" y="180" width="135" height="3" />
        </g>
        <g className="openings">
          <rect x="130" y="304" width="40" height="7" className={view.devices["entrance/door"]?.state.position === "open" ? "open" : ""} />
          <rect x="290" y="69" width="50" height="7" className={view.devices["bedroom/window"]?.state.open === true ? "open" : ""} />
          <rect x="384" y="110" width="7" height="40" />
          <rect x="246" y="130" width="5" height="30" />
          <rect x="246" y="240" width="5" height="30" />
        </g>
        <g className="room-labels">
          <text x="82" y="92">{`Phòng khách${typeof temp === "number" ? ` · ${temp}°C` : ""}`}</text>
          <text x="258" y="96">Phòng ngủ</text>
          <text x="258" y="200">Bếp</text>
          <text x="394" y="196">Ban công</text>
          <text x="76" y="352">Lối vào</text>
        </g>
        {DEVICES.map((d) => {
          const pos = MARKERS[d.id];
          if (!pos) return null;
          const state = view.devices[d.id]?.state;
          const look = lookOf(d, state);
          const clickable = tapCommand(d, state) !== null;
          const offline = !boardOnline(view, d.board);
          return (
            <g
              key={d.id}
              className={`marker ${look} ${clickable ? "clickable" : ""} ${offline ? "offline" : ""} ${focus === d.id ? "focused" : ""}`}
              transform={`translate(${pos[0]} ${pos[1]})`}
              role="button"
              tabIndex={0}
              aria-label={`${d.number}. ${d.label}: ${summary(d, state)}`}
              onClick={() => tap(d)}
              onPointerEnter={() => setHover(d.id)}
              onPointerLeave={() => setHover(undefined)}
              onFocus={() => setHover(d.id)}
              onBlur={() => setHover(undefined)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), tap(d))}
            >
              <title>{`${d.label}: ${summary(d, state)}`}</title>
              <circle r={22} className="hit" />
              <circle r={15} className="dot" />
              <Icon name={d.id} x={-10} y={-10} size={20} />
            </g>
          );
        })}
      </svg>
      <p className="map-caption" aria-live="polite">
        {focused ? (
          <>
            <strong>
              {focused.number}. {focused.label}
            </strong>
            : {summary(focused, view.devices[focused.id]?.state)}
            {!boardOnline(view, focused.board) && " (board mất kết nối)"}
          </>
        ) : (
          <span className="muted">Chạm biểu tượng để xem trạng thái; đèn, quạt, còi bật tắt, cửa và giàn phơi đổi vị trí.</span>
        )}
      </p>
      <div className="legend">
        <span><i className="sw active" />Đang chạy</span>
        <span><i className="sw idle" />Đang tắt</span>
        <span><i className="sw warning" />Cần chú ý</span>
        <span><i className="sw alarm" />Nguy hiểm</span>
        <span><i className="sw unknown" />Chưa có dữ liệu</span>
      </div>
    </section>
  );
}
