// Ô điều khiển một thiết bị. Mỗi loại thiết bị (DeviceKind) có điều khiển riêng, lệnh giống docs/mqtt-topics.md.
// Lệnh được kiểm tra bằng đúng hàm của server trước khi gửi, sai thì báo ngay không cần gọi server.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { sendCommand } from "../api.ts";
import { ask, commandConfirm } from "../confirm.ts";
import { isRaining } from "../rain.ts";
import { binaryLabel, BINARY_LABELS } from "../deviceText.ts";
import { Icon } from "../icons.tsx";
import { shortName } from "../layout.ts";
import { notify, reportError } from "../notify.ts";
import { lookOf } from "../look.ts";
import { pendingStatus, pendingVersion, settlePending, startPending, subscribePending, type PendingStatus } from "../pending.ts";
import { checkCommand, findDevice, positionLabel, type DeviceInfo, type DeviceSnapshot } from "../shared.ts";
import { IconButton, Seg, Switch } from "../ui.tsx";

export { BINARY_LABELS };

interface Props {
  device: DeviceInfo;
  snapshot: DeviceSnapshot | undefined;
  online: boolean;
  /** Lưu ý nói ngay dưới tên thiết bị (ví dụ giàn phơi ngoài trời mưa); thiết bị thành màu cần chú ý. */
  warning?: string;
}

/** Board không trả lời lệnh trong thời gian chờ. */
function reportLate(deviceId: string): void {
  const label = findDevice(deviceId)?.label ?? deviceId;
  notify(`${label}: bo mạch chưa trả lời lệnh. Kiểm tra bo mạch còn điện và WiFi.`, "warning");
}

/** Gửi lệnh: kiểm tra, hỏi lại nếu là việc khó rút lại (mở cửa), rồi chờ board trả lời. */
export function send(deviceId: string, command: Record<string, unknown>): void {
  const checked = checkCommand(deviceId, command);
  if (!checked.ok) {
    reportError(new Error(checked.error));
    return;
  }
  // Câu hỏi hiện có: mở cửa chính, đưa giàn phơi ra lúc đang mưa.
  void ask(commandConfirm(deviceId, command, isRaining())).then((ok) => {
    if (!ok) return;
      // Đánh dấu chờ trước khi gọi server: board trong mạng nhà có thể trả state trước cả câu trả lời HTTP.
      startPending(deviceId, reportLate);
      sendCommand(deviceId, checked.command).catch((error) => {
        settlePending(deviceId);
        reportError(error);
      });
  });
}

/** Trạng thái lệnh đang chờ của một thiết bị, tự vẽ lại khi đổi. */
export function usePending(deviceId: string): PendingStatus | undefined {
  useSyncExternalStore(subscribePending, pendingVersion, pendingVersion);
  return pendingStatus(deviceId);
}

export const PENDING_LABEL: Record<PendingStatus, string> = { waiting: "đang gửi...", late: "bo mạch chưa trả lời" };

/** Một thiết bị trong bảng phòng: biểu tượng, tên, điều khiển bên phải; thanh trượt và ô chữ nằm ở dòng dưới. */
export function DeviceCard({ device, snapshot, online, warning }: Props) {
  const state = snapshot?.state;
  const pending = usePending(device.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const look = warning && online ? "warning" : lookOf(device, state);
  const tone = look === "active" ? (device.id.endsWith("-light") ? "on" : "run") : look === "alarm" ? "bad" : look === "warning" ? "warn" : "";
  // Board mất kết nối thì không hiện giá trị cũ như thể còn đúng (hướng dẫn của Apple Home): nói rõ là không có tín hiệu.
  const { control, extra } = !state
    ? { control: <span className="muted">Chưa có dữ liệu</span>, extra: null }
    : !online
      ? { control: <span className="muted">Không có tín hiệu</span>, extra: null }
      : parts(device, state, { editing, setEditing, draft, setDraft });
  // Mất kết nối thì dòng chữ nói một lần ở đầu bảng phòng (RoomPanel), từng thiết bị chỉ ghi "Không có tín hiệu".
  const note = !online ? "" : pending ? PENDING_LABEL[pending] : (warning ?? "");
  return (
    <article className={`dev ${look} ${online ? "" : "offline"}`} aria-label={device.label} aria-busy={pending === "waiting"}>
      <div className={`row ${tone}`}>
        <span className="chipic">
          <Icon name={device.id} size={18} />
        </span>
        <span className="n">
          {shortName(device.id, device.label)}
          {note && <small className={pending === "late" || (!pending && warning) ? "late" : ""}>{note}</small>}
        </span>
        {control}
      </div>
      {extra}
    </article>
  );
}

function parts(device: DeviceInfo, state: Record<string, unknown>, ui: { editing: boolean; setEditing: (v: boolean) => void; draft: string; setDraft: (v: string) => void }): { control: ReactNode; extra: ReactNode } {
  const id = device.id;
  const only = (control: ReactNode) => ({ control, extra: null });
  const toggle = <Switch on={state.on === true} label={device.label} onChange={(on) => send(id, { on })} />;
  switch (device.kind) {
    case "dimmer":
      // Thanh trượt chỉ hiện khi đang bật (như Apple Home): tắt thì chỉ còn công tắc, gọn và khỏi tưởng đang chạy.
      return { control: toggle, extra: state.on === true ? <LevelSlider label={device.label} value={num(state.level)} onCommit={(level) => send(id, { on: level > 0, level })} /> : null };
    case "switch":
      return only(toggle);
    case "position":
      return only(<Seg value={String(state.position)} label={device.label} options={(device.positions ?? []).map((p) => ({ id: p, label: capitalize(positionLabel(p)) }))} onChange={(position) => send(id, { position })} />);
    case "display": {
      const text = typeof state.text === "string" ? state.text : "";
      const close = () => ui.setEditing(false);
      return {
        control: (
          <>
            <DisplayValue text={text} />
            {ui.editing ? (
              <>
                <IconButton icon="x" label="Đóng" danger onClick={close} />
                <IconButton icon="check" label="Gửi" on disabled={displayTextTooLong(ui.draft)} onClick={() => (send(id, { text: ui.draft }), close())} />
              </>
            ) : (
              <IconButton icon="sliders" label="Đổi chữ" aria-expanded={false} onClick={() => (ui.setDraft(text), ui.setEditing(true))} />
            )}
          </>
        ),
        extra: ui.editing ? <DisplayEditor draft={ui.draft} onChange={ui.setDraft} /> : null,
      };
    }
    case "climate":
      return only(
        <span className="v">
          {typeof state.temp === "number" ? `${state.temp}°C` : "lỗi cảm biến"}
          <small>{typeof state.humidity === "number" ? `${state.humidity}%` : "lỗi cảm biến ẩm"}</small>
        </span>,
      );
    case "gas":
      return only(
        state.alarm === true ? (
          <span className="tag bad">Có gas</span>
        ) : (
          <span className="v">
            {typeof state.ppm_raw === "number" ? state.ppm_raw : "lỗi cảm biến"}
            <small>bình thường</small>
          </span>
        ),
      );
    case "light-sensor":
      return only(
        <span className="v">
          {typeof state.light_raw === "number" ? state.light_raw : "lỗi cảm biến"}
          <small>{state.dark === true ? "tối" : state.dark === false ? "sáng" : ""}</small>
        </span>,
      );
    case "binary": {
      const value = state[device.field ?? ""];
      // Cảm biến mưa có cả số đo (rain_raw, càng thấp càng ướt): hiện như cảm biến gas và ánh sáng.
      if (device.field === "raining" && typeof state.rain_raw === "number") {
        return only(
          <span className="v">
            {state.rain_raw}
            <small>{binaryLabel(device.field, value).toLowerCase()}</small>
          </span>,
        );
      }
      return only(<span className={`tag ${value === true && device.field === "open" ? "warn" : ""}`}>{binaryLabel(device.field, value)}</span>);
    }
    case "card-reader":
      return only(typeof state.uid === "string" ? <code className="tag">{state.uid}</code> : <span className="tag">Chưa có thẻ</span>);
  }
}

/** Thanh trượt chỉ gửi lệnh khi thả tay (hoặc nhả phím), để không gửi hàng chục lệnh khi kéo. */
function LevelSlider({ label, value, onCommit }: { label: string; value: number; onCommit: (level: number) => void }) {
  const [local, setLocal] = useState(value);
  const dragging = useRef(false);
  useEffect(() => {
    if (!dragging.current) setLocal(value);
  }, [value]);
  const commit = () => {
    dragging.current = false;
    if (local !== value) onCommit(local);
  };
  return (
    <div className="level">
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={local}
        style={{ "--p": `${local}%` } as React.CSSProperties}
        onPointerDown={() => (dragging.current = true)}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        aria-label={`Mức ${label.toLowerCase()}`}
      />
      <span>{local}%</span>
    </div>
  );
}

const DISPLAY_LINES = 4;
const DISPLAY_CHARS = 16;

/** Chữ đang hiện ở màn hình cửa. Đổi chữ ở ô riêng của DisplayEditor, mở bằng nút ở đầu hàng. */
function DisplayValue({ text }: { text: string }) {
  return <span className="v oled">{text ? `“${text.replace(/\n/g, " / ")}”` : "Trống"}</span>;
}

export const displayTextTooLong = (text: string) => {
  const lines = text.split("\n");
  return lines.length > DISPLAY_LINES || lines.some((l) => [...l.normalize("NFC")].length > DISPLAY_CHARS);
};

/** Ô đổi chữ cho màn hình cửa (OLED 4 dòng, mỗi dòng 16 ký tự). Mở bằng nút ở đầu hàng, hai nút X và tích ở đó đóng hoặc gửi. */
export function DisplayEditor({ draft, onChange }: { draft: string; onChange: (text: string) => void }) {
  const tooLong = displayTextTooLong(draft);
  return (
    <div className="fixed-edit display-editor">
      <textarea className="input" rows={DISPLAY_LINES} value={draft} aria-label="Chữ mới" onChange={(e) => onChange(e.target.value)} />
      <p className={`sub ${tooLong ? "danger" : ""}`}>
        Tối đa {DISPLAY_LINES} dòng, mỗi dòng {DISPLAY_CHARS} ký tự
      </p>
    </div>
  );
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
