// Bảng bên phải mặt bằng: thiết bị của phòng đang chọn. Phía trên có một nhãn tóm tắt: báo động, cần chú ý, bao nhiêu đang chạy, tắt hết.

import { boardOnline, type HouseView } from "../houseState.ts";
import { ROOM_LAYOUT } from "../layout.ts";
import { lookOf, type Look } from "../look.ts";
import { findDevice, type DeviceInfo } from "../shared.ts";
import { Panel, Tag, type TagTone } from "../ui.tsx";
import { DeviceCard } from "./DeviceCard.tsx";

const CONTROLLABLE = new Set(["dimmer", "switch", "position"]);

export interface RoomSummary {
  tone: "idle" | "active" | "warning" | "alarm";
  text: string;
}

/** Nhãn của phòng, hoặc null nếu phòng chỉ có cảm biến (không có gì để "tắt hết"). */
export function roomSummary(devices: DeviceInfo[], view: HouseView): RoomSummary | null {
  const looks = devices.map((d): [DeviceInfo, Look] => [d, lookOf(d, view.devices[d.id]?.state)]);
  if (looks.some(([, l]) => l === "alarm")) return { tone: "alarm", text: "Báo động" };
  if (looks.some(([, l]) => l === "warning")) return { tone: "warning", text: "Cần chú ý" };
  const running = looks.filter(([d, l]) => CONTROLLABLE.has(d.kind) && l === "active").length;
  if (running > 0) return { tone: "active", text: `${running} đang chạy` };
  return devices.some((d) => CONTROLLABLE.has(d.kind)) ? { tone: "idle", text: "Tắt hết" } : null;
}

const TONES: Record<RoomSummary["tone"], TagTone> = { idle: "", active: "ok", warning: "warn", alarm: "bad" };

export function RoomPanel({ view, room }: { view: HouseView; room: string }) {
  const layout = ROOM_LAYOUT.find((r) => r.id === room) ?? ROOM_LAYOUT[0]!;
  const devices = layout.devices.map(findDevice).filter((d): d is DeviceInfo => d !== undefined);
  const summary = roomSummary(devices, view);
  return (
    <Panel title={layout.name} tag={summary && <Tag tone={TONES[summary.tone]}>{summary.text}</Tag>} className="roompanel">
      <div role="list" aria-label={`Thiết bị ở ${layout.name}`}>
        {devices.map((d) => (
          <DeviceCard key={d.id} device={d} snapshot={view.devices[d.id]} online={boardOnline(view, d.board)} />
        ))}
      </div>
    </Panel>
  );
}
