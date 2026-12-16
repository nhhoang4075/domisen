// Trang Điều khiển, phần phòng: mỗi phòng một thẻ có tóm tắt ngay ở đầu thẻ (kiểu Apple Home, Home Assistant),
// để nhìn qua biết phòng nào đang chạy, và có nút tắt nhanh đèn của phòng.

import { boardOnline, type HouseView } from "../houseState.ts";
import { lookOf, type Look } from "../look.ts";
import { DEVICES, ROOMS, type DeviceInfo } from "../shared.ts";
import { DeviceCard, send } from "./DeviceCard.tsx";

/** Đèn là thiết bị chỉnh sáng có id kết thúc bằng "-light". Quạt cũng chỉnh được nhưng không tắt chung với đèn. */
export const isLight = (d: DeviceInfo) => d.kind === "dimmer" && d.id.endsWith("-light");

const CONTROLLABLE = new Set(["dimmer", "switch", "position"]);

export interface RoomSummary {
  tone: "idle" | "active" | "warning" | "alarm";
  text: string;
}

/** Một dòng tóm tắt của phòng: nguy hiểm, cần chú ý, bao nhiêu thiết bị đang chạy, hoặc yên. */
export function roomSummary(devices: DeviceInfo[], view: HouseView): RoomSummary {
  const looks = devices.map((d): [DeviceInfo, Look] => [d, lookOf(d, view.devices[d.id]?.state)]);
  if (looks.some(([, l]) => l === "alarm")) return { tone: "alarm", text: "Báo động" };
  if (looks.some(([, l]) => l === "warning")) return { tone: "warning", text: "Cần chú ý" };
  const running = looks.filter(([d, l]) => CONTROLLABLE.has(d.kind) && l === "active").length;
  return running > 0 ? { tone: "active", text: `${running} đang chạy` } : { tone: "idle", text: "Đang yên" };
}

export function Rooms({ view }: { view: HouseView }) {
  const rooms = Object.keys(ROOMS).filter((room) => DEVICES.some((d) => d.id.startsWith(`${room}/`)));
  return (
    <div className="rooms">
      {rooms.map((room) => {
        const devices = DEVICES.filter((d) => d.id.startsWith(`${room}/`));
        const summary = roomSummary(devices, view);
        const lightsOn = devices.filter((d) => isLight(d) && view.devices[d.id]?.state.on === true && boardOnline(view, d.board));
        return (
          <section key={room} className="card room">
            <header className="room-head">
              <h2>{ROOMS[room]}</h2>
              <span className={`room-summary ${summary.tone}`}>{summary.text}</span>
              {lightsOn.length > 0 && (
                <button className="room-action" onClick={() => lightsOn.forEach((d) => send(d.id, { on: false }))}>
                  Tắt đèn
                </button>
              )}
            </header>
            {devices.map((d) => (
              <DeviceCard key={d.id} device={d} snapshot={view.devices[d.id]} online={boardOnline(view, d.board)} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
