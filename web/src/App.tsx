// Khung trang: thanh trên cùng, cảnh báo, các thẻ (tab) chuyển bằng địa chỉ #...

import { useEffect, useState } from "react";
import { BOARD_LABELS } from "./boards.ts";
import { getToken, lock } from "./auth.ts";
import { AlertBanner, Toasts } from "./components/Alerts.tsx";
import { BoardsPanel } from "./components/BoardsPanel.tsx";
import { ClimateChart } from "./components/ClimateChart.tsx";
import { ConfirmDialog } from "./components/ConfirmDialog.tsx";
import { CardsPanel, GasDemoPanel } from "./components/Cards.tsx";
import { EventLog } from "./components/EventLog.tsx";
import { FixedRuleSettingsPanel } from "./components/FixedRuleSettings.tsx";
import { Happening, StatusStrip } from "./components/Happening.tsx";
import { HouseMap } from "./components/HouseMap.tsx";
import { ModeBar } from "./components/ModeBar.tsx";
import { PushPanel } from "./components/PushPanel.tsx";
import { RulesEditor } from "./components/RulesEditor.tsx";
import { Rooms } from "./components/Rooms.tsx";
import { ThemeSwitch } from "./components/ThemeSwitch.tsx";
import { VoiceButton } from "./components/Voice.tsx";
import { boardOnline, type HouseView } from "./houseState.ts";
import { useHouse, type Connection } from "./useHouse.ts";

const TABS = [
  { id: "dieu-khien", label: "Điều khiển" },
  { id: "bieu-do", label: "Biểu đồ" },
  { id: "luat", label: "Luật" },
  { id: "nhat-ky", label: "Nhật ký" },
  { id: "cai-dat", label: "Cài đặt" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function useTab(): TabId {
  const read = (): TabId => {
    const id = location.hash.slice(1);
    return TABS.some((t) => t.id === id) ? (id as TabId) : "dieu-khien";
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const onHash = () => setTab(read());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return tab;
}

export function App() {
  const { view, connection } = useHouse();
  // Đã từng có dữ liệu mà mất WebSocket thì làm mờ phần dưới, để không ai tin nhầm số liệu cũ.
  const stale = connection !== "open" && Object.keys(view.devices).length > 0;
  const tab = useTab();
  return (
    <>
      <header className="topbar">
        <h1>Domisen</h1>
        <ConnectionBadge connection={connection} view={view} />
        <nav className="tabs">
          {TABS.map((t) => (
            <a key={t.id} href={`#${t.id}`} className={t.id === tab ? "active" : ""} aria-current={t.id === tab ? "page" : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
        <ThemeSwitch />
        {getToken() && (
          <button className="lock-button" onClick={lock} title="Khóa lại, lần sau phải nhập PIN">
            Khóa
          </button>
        )}
      </header>
      <AlertBanner alerts={view.alerts} />
      <div className="subbar">
        <ModeBar mode={view.mode} />
        <VoiceButton mode={view.mode} />
      </div>
      <main className={stale ? "stale" : ""}>
        {stale && (
          <p className="stale-note" role="status">
            Đang nối lại server, số liệu dưới đây có thể đã cũ.
          </p>
        )}
        {tab === "dieu-khien" && (
          <>
            <StatusStrip view={view} />
            <div className="control-layout">
              <Rooms view={view} />
              <div className="side">
                <HouseMap view={view} />
                <Happening view={view} />
              </div>
            </div>
          </>
        )}
        {tab === "bieu-do" && <ClimateChart liveTemp={view.devices["living/climate"]?.state.temp} />}
        {tab === "luat" && <RulesEditor />}
        {tab === "nhat-ky" && <EventLog live={view.events} />}
        {tab === "cai-dat" && (
          <>
            <FixedRuleSettingsPanel />
            <BoardsPanel view={view} />
            <PushPanel />
            <CardsPanel lastCard={view.lastCard} />
            <GasDemoPanel active={view.alerts.some((a) => a.id === "gas-demo")} />
          </>
        )}
      </main>
      <Toasts />
      <ConfirmDialog />
    </>
  );
}

function ConnectionBadge({ connection, view }: { connection: Connection; view: HouseView }) {
  if (connection !== "open") {
    return <span className="badge warning">{connection === "connecting" ? "Đang nối server..." : "Mất kết nối server, đang nối lại"}</span>;
  }
  return (
    <span className="boards">
      {Object.entries(BOARD_LABELS).map(([board, label]) => (
        <span key={board} className={`board ${boardOnline(view, board) ? "good" : ""}`}>
          Board {label.toLowerCase()}: {boardOnline(view, board) ? "đang chạy" : "mất kết nối"}
        </span>
      ))}
    </span>
  );
}
