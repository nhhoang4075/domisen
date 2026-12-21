// Tab Nhà: mặt bằng ở giữa (chọn phòng, bấm thiết bị, đổi chế độ), bảng phòng đang chọn và nhật ký gần đây ở bên cạnh.

import { useEffect, useState } from "react";
import type { HouseView } from "../houseState.ts";
import { AlertActions, Chips, Happening, StatusPill } from "./Happening.tsx";
import { HouseMap } from "./HouseMap.tsx";
import { ModeDock } from "./ModeDock.tsx";
import { RoomPanel } from "./RoomPanel.tsx";

export function Home({ view }: { view: HouseView }) {
  const [room, setRoom] = useState("living");
  // Có gas thì nhảy sang bếp: chỗ cần nhìn là đó.
  const gas = view.devices["kitchen/gas"]?.state.alarm === true;
  useEffect(() => {
    if (gas) setRoom("kitchen");
  }, [gas]);
  return (
    <div className="stage">
      <section className="tray" aria-label="Ngôi nhà">
        <div className="plan">
          <div className="plan-top">
            <span className="status">
              <StatusPill view={view} />
              <AlertActions alerts={view.alerts} />
            </span>
            <Chips view={view} />
          </div>
          <div className="map">
            <HouseMap view={view} selected={room} onSelect={setRoom} />
          </div>
          <ModeDock mode={view.mode} />
        </div>
      </section>
      <aside className="stack">
        <RoomPanel view={view} room={room} />
        <Happening view={view} />
      </aside>
    </div>
  );
}
