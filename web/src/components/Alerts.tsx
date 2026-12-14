// Dải cảnh báo ở đầu trang (gas, mất kết nối board, đột nhập) và thông báo ngắn ở góc.

import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { setMode } from "../mode.ts";
import { dismiss, onToasts, reportError, type Toast } from "../notify.ts";
import type { Alert } from "../shared.ts";

export function AlertBanner({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  return (
    <div className="alerts" role="alert">
      {alerts.map((a) => (
        <div key={a.id} className={`alert ${a.severity}`}>
          <span className="icon" aria-hidden>
            {a.severity === "alarm" ? "⚠" : "!"}
          </span>
          <strong>{a.severity === "alarm" ? "Nguy hiểm" : "Chú ý"}:</strong> {a.message}
          {a.id === "intrusion" && <button onClick={() => setMode("home", "away")}>Tôi đã về, tắt báo động</button>}
          {a.id === "gas-demo" && <button onClick={() => post("/api/demo/gas", { on: false }).catch(reportError)}>Dừng giả lập</button>}
          <span className="since">từ {new Date(a.since).toLocaleTimeString("vi-VN")}</span>
        </div>
      ))}
    </div>
  );
}

export function Toasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => onToasts(setToasts), []);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} className={`toast ${t.tone}`} onClick={() => dismiss(t.id)}>
          {t.message}
        </button>
      ))}
    </div>
  );
}
