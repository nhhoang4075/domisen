// Ô "Đang xảy ra" dưới mặt bằng: tình trạng chung của nhà và vài dòng nhật ký mới nhất, để không phải đổi sang thẻ Nhật ký.

import { boardOnline, type HouseView } from "../houseState.ts";
import { MODE_BUTTONS } from "./ModeBar.tsx";

/** Số dòng nhật ký hiện ở đây. */
export const RECENT_EVENTS = 4;

const BOARDS: { id: string; label: string }[] = [
  { id: "guard", label: "An ninh" },
  { id: "comfort", label: "Tiện nghi" },
];

/** Câu tóm tắt một dòng: có báo động thì nói ngay, không thì nói nhà bình thường. */
export function summaryLine(view: HouseView): { tone: "good" | "warning" | "alarm"; text: string } {
  const alarm = view.alerts.find((a) => a.severity === "alarm");
  if (alarm) return { tone: "alarm", text: alarm.message };
  const offline = BOARDS.filter((b) => !boardOnline(view, b.id));
  if (offline.length > 0) return { tone: "warning", text: `Board ${offline.map((b) => b.label.toLowerCase()).join(", ")} mất kết nối` };
  const warning = view.alerts[0];
  if (warning) return { tone: "warning", text: warning.message };
  const mode = MODE_BUTTONS.find((m) => m.id === view.mode)?.label ?? view.mode;
  return { tone: "good", text: `Mọi thứ bình thường. Chế độ ${mode}.` };
}

/** Dải trạng thái trên cùng trang Điều khiển: một câu nói nhà đang thế nào, kèm nhiệt độ trong nhà. */
export function StatusStrip({ view }: { view: HouseView }) {
  const line = summaryLine(view);
  const climate = view.devices["living/climate"]?.state;
  const temp = typeof climate?.temp === "number" ? `${climate.temp}°C` : undefined;
  const humidity = typeof climate?.humidity === "number" ? `${climate.humidity}%` : undefined;
  return (
    <p className={`status-strip ${line.tone}`} role="status">
      <i aria-hidden />
      <span className="line">{line.text}</span>
      {(temp || humidity) && <span className="climate">{[temp, humidity && `ẩm ${humidity}`].filter(Boolean).join(" · ")}</span>}
    </p>
  );
}

export function Happening({ view }: { view: HouseView }) {
  const recent = view.events.slice(0, RECENT_EVENTS);
  return (
    <section className="card happening" aria-label="Đang xảy ra">
      <h2>Nhật ký gần đây</h2>
      {recent.length === 0 && <p className="muted">Chưa có gì.</p>}
      {recent.length > 0 && (
        <ol className="recent">
          {recent.map((e) => (
            <li key={e.id} className={e.severity}>
              <time dateTime={e.at}>{new Date(e.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</time>
              <span>{e.message}</span>
            </li>
          ))}
        </ol>
      )}
      <a className="more" href="#nhat-ky">
        Xem toàn bộ nhật ký
      </a>
    </section>
  );
}
