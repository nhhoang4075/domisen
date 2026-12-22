import { useEffect, useState } from "react";
import { getToken, lock } from "./auth.ts";
import { AlertBanner, Toasts } from "./components/Alerts.tsx";
import { ClimateChart } from "./components/ClimateChart.tsx";
import { ConfirmDialog } from "./components/ConfirmDialog.tsx";
import { EventLog } from "./components/EventLog.tsx";
import { Home } from "./components/Home.tsx";
import { RulesEditor } from "./components/RulesEditor.tsx";
import { Settings } from "./components/Settings.tsx";
import { ThemeButton } from "./components/ThemeSwitch.tsx";
import { boardOnline, type HouseView } from "./houseState.ts";
import { BOARD_LABELS } from "./boards.ts";
import { Icon } from "./icons.tsx";
import { Logo } from "./logo.tsx";
import { PAGES, type TabId } from "./pages.ts";
import { go, useTab } from "./route.ts";
import { runShortcut } from "./shortcut.ts";
import { TipLayer } from "./tip.tsx";
import { IconButton } from "./ui.tsx";
import { syncPush } from "./push.ts";
import { useHouse, type Connection } from "./useHouse.ts";

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: "home", label: "Nhà", icon: "home" },
  { id: "charts", label: "Biểu đồ", icon: "chart" },
  { id: "automation", label: "Tự động", icon: "rules" },
  { id: "log", label: "Nhật ký", icon: "clock" },
  { id: "settings", label: "Cài đặt", icon: "sliders" },
];

export function App() {
  const { view, connection } = useHouse();
  const stale = connection !== "open" && Object.keys(view.devices).length > 0;
  const tab = useTab();
  useEffect(runShortcut, []);
  useEffect(() => {
    syncPush().catch(() => {});
  }, []);
  return (
    <>
      <header className="top">
        <a className="brand" href={PAGES.home} onClick={go} aria-label="Domisen, về trang Nhà">
          <Logo />
          <span>Domisen</span>
        </a>
        <nav className="tabs" aria-label="Mục chính">
          {TABS.map((t) => (
            <a key={t.id} href={PAGES[t.id]} onClick={go} className="tab" aria-current={t.id === tab ? "page" : undefined}>
              <Icon name={t.icon} size={20} />
              <span>{t.label}</span>
            </a>
          ))}
        </nav>
        <div className="tools">
          <Boards view={view} connection={connection} />
          {getToken() && <IconButton icon="away" label="Khóa lại, lần sau phải nhập PIN" onClick={lock} />}
          <ThemeButton />
        </div>
      </header>
      <main className="page">
        {connection !== "open" && (
          <div className="banner netbanner">
            <span className="pill warn" role="status">
              <i className="dot" aria-hidden />
              {connection === "connecting" ? "Đang nối máy chủ..." : "Mất kết nối máy chủ, đang nối lại"}
              {stale && <span className="aside">số liệu có thể đã cũ</span>}
            </span>
          </div>
        )}
        {tab !== "home" && <AlertBanner alerts={view.alerts} />}
        <div className={stale ? "stale" : ""}>
          {tab === "home" && <Home view={view} />}
          {tab === "charts" && <ClimateChart />}
          {tab === "automation" && <RulesEditor />}
          {tab === "log" && <EventLog live={view.events} />}
          {tab === "settings" && <Settings view={view} />}
        </div>
      </main>
      <Toasts />
      <ConfirmDialog />
      <TipLayer />
    </>
  );
}

function Boards({ view, connection }: { view: HouseView; connection: Connection }) {
  return (
    <div className={`boards ${connection === "open" ? "" : "hide"}`} title="Tình trạng bo mạch">
      {Object.entries(BOARD_LABELS).map(([board, label]) => (
        <span key={board}>
          <i className={`dot ${boardOnline(view, board) ? "" : "off"}`} aria-hidden />
          {label}
          <span className="sr-only">{boardOnline(view, board) ? " đang chạy" : " mất kết nối"}</span>
        </span>
      ))}
    </div>
  );
}
