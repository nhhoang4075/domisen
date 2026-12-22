import { useEffect, useState } from "react";
import { dismiss, onToasts, type Toast } from "../notify.ts";
import type { Alert } from "../shared.ts";
import { AlertActions, hhmm } from "./Happening.tsx";

export function AlertBanner({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  return (
    <div className="banner" role="alert">
      {alerts.map((a) => (
        <span key={a.id} className={`pill ${a.severity === "alarm" ? "alarm" : "warn"}`}>
          <i className="dot" aria-hidden />
          {a.message}
          <span className="mono">từ {hhmm(a.since)}</span>
        </span>
      ))}
      <AlertActions alerts={alerts} />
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
