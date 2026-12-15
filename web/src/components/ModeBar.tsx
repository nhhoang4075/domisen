// Bốn nút chế độ một chạm (docs/server.md, mục "Chế độ").

import { Icon } from "../icons.tsx";
import { setMode } from "../mode.ts";

export const MODE_BUTTONS = [
  { id: "home", label: "Về nhà", hint: "Mở cửa, bật đèn, mở rèm, chào mừng" },
  { id: "sleep", label: "Đi ngủ", hint: "Tắt đèn, đèn ngủ 20%, đóng rèm, khóa cửa" },
  { id: "guest", label: "Tiếp khách", hint: "Đèn sáng hết, quạt, đèn màu ấm" },
  { id: "away", label: "Vắng nhà", hint: "Tắt hết, khóa cửa, bật chống trộm sau 10 giây" },
] as const;

export function ModeBar({ mode }: { mode: string }) {
  return (
    <div className="modes" role="group" aria-label="Chế độ">
      {MODE_BUTTONS.map((m) => (
        <button key={m.id} className={m.id === mode ? "active" : ""} aria-pressed={m.id === mode} onClick={() => setMode(m.id, mode)}>
          <Icon name={m.id} />
          <span className="mode-label">{m.label}</span>
          <small className="mode-hint">{m.hint}</small>
        </button>
      ))}
    </div>
  );
}
