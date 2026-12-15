// Ô điều khiển một thiết bị. Mỗi loại thiết bị (DeviceKind) có điều khiển riêng, lệnh giống docs/mqtt-topics.md.
// Lệnh được kiểm tra bằng đúng hàm của server trước khi gửi, sai thì báo ngay không cần gọi server.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { sendCommand } from "../api.ts";
import { ask, commandConfirm } from "../confirm.ts";
import { Icon } from "../icons.tsx";
import { notify, reportError } from "../notify.ts";
import { lookOf } from "../look.ts";
import { pendingStatus, pendingVersion, settlePending, startPending, subscribePending, type PendingStatus } from "../pending.ts";
import { checkCommand, findDevice, positionLabel, type DeviceInfo, type DeviceSnapshot } from "../shared.ts";

interface Props {
  device: DeviceInfo;
  snapshot: DeviceSnapshot | undefined;
  online: boolean;
}

/** Board không trả lời lệnh trong thời gian chờ. */
function reportLate(deviceId: string): void {
  const label = findDevice(deviceId)?.label ?? deviceId;
  notify(`${label}: board chưa trả lời lệnh. Kiểm tra board còn điện và WiFi.`, "warning");
}

/** Gửi lệnh: kiểm tra, hỏi lại nếu là việc khó rút lại (mở cửa), rồi chờ board trả lời. */
export function send(deviceId: string, command: Record<string, unknown>): void {
  const checked = checkCommand(deviceId, command);
  if (!checked.ok) {
    reportError(new Error(checked.error));
    return;
  }
  // Hai câu hỏi hiện có đều là mở cửa chính.
  void ask(commandConfirm(deviceId, command), "Mở cửa").then((ok) => {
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

export const PENDING_LABEL: Record<PendingStatus, string> = { waiting: "đang gửi...", late: "board chưa trả lời" };

/** Một dòng thiết bị: biểu tượng, tên, điều khiển bên phải; thanh trượt, màu, chữ nằm ở dòng dưới. */
export function DeviceCard({ device, snapshot, online }: Props) {
  const state = snapshot?.state;
  const pending = usePending(device.id);
  const look = lookOf(device, state);
  const { control, extra } = state ? parts(device, state, !online) : { control: <span className="muted">Chưa có dữ liệu</span>, extra: null };
  const tint = device.kind === "color-light" && look === "active" && typeof state?.color === "string" ? state.color : undefined;
  return (
    <article className={`device ${look} ${online ? "" : "offline"}`} aria-label={device.label} aria-busy={pending === "waiting"}>
      <span className="device-icon" style={tint ? { background: tint } : undefined}>
        <Icon name={device.id} />
      </span>
      <div className="device-name">
        <h3>{device.label}</h3>
        {!online && <span className="badge muted">board mất kết nối</span>}
        {online && pending && <span className={`badge ${pending === "late" ? "warning" : "pending"}`}>{PENDING_LABEL[pending]}</span>}
      </div>
      <div className="device-control">{control}</div>
      {extra && <div className="device-extra">{extra}</div>}
    </article>
  );
}

function parts(device: DeviceInfo, state: Record<string, unknown>, disabled: boolean): { control: ReactNode; extra: ReactNode } {
  const id = device.id;
  const toggle = <Toggle label={device.label} on={state.on === true} disabled={disabled} onChange={(on) => send(id, { on })} />;
  const level = <LevelSlider value={num(state.level)} disabled={disabled} onCommit={(level) => send(id, { on: level > 0, level })} />;
  const only = (control: ReactNode) => ({ control, extra: null });
  switch (device.kind) {
    case "dimmer":
      return { control: toggle, extra: level };
    case "switch":
      return only(toggle);
    case "position":
      return only(
        <div className="segmented" role="group" aria-label={device.label}>
          {(device.positions ?? []).map((p) => (
            <button key={p} className={state.position === p ? "active" : ""} aria-pressed={state.position === p} disabled={disabled} onClick={() => send(id, { position: p })}>
              {capitalize(positionLabel(p))}
            </button>
          ))}
        </div>,
      );
    case "color-light":
      return {
        control: toggle,
        extra: (
          <>
            <ColorPicker value={typeof state.color === "string" ? state.color : "#FFFFFF"} disabled={disabled} onCommit={(color) => send(id, { on: true, color })} />
            {level}
          </>
        ),
      };
    case "display":
      return { control: null, extra: <DisplayEditor text={typeof state.text === "string" ? state.text : ""} disabled={disabled} onSend={(text) => send(id, { text })} /> };
    case "climate":
      return only(
        <div className="readings">
          <Reading value={state.temp} unit="°C" label="Nhiệt độ" />
          <Reading value={state.humidity} unit="%" label="Độ ẩm" />
        </div>,
      );
    case "gas":
      return only(
        <div className="readings">
          <Reading value={state.ppm_raw} unit="" label="Số đo thô" />
          <span className={`badge ${state.alarm === true ? "alarm" : "good"}`}>{state.alarm === true ? "Có gas" : "Bình thường"}</span>
        </div>,
      );
    case "light-sensor":
      return only(
        <div className="readings">
          <Reading value={state.light_raw} unit="" label="Số đo thô" />
          <span className="badge">{state.dark === true ? "Trời tối" : state.dark === false ? "Trời sáng" : "Không rõ"}</span>
        </div>,
      );
    case "binary": {
      const value = state[device.field ?? ""];
      return only(<span className={`badge ${value === true ? "on" : ""}`}>{binaryLabel(device.field, value)}</span>);
    }
    case "card-reader":
      return only(<span className="muted">Thẻ gần nhất: {typeof state.uid === "string" ? <code>{state.uid}</code> : "chưa có"}</span>);
  }
}

function Toggle({ label, on, disabled, onChange }: { label: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  return (
    <button className={`toggle ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="toggle-text">{on ? "Bật" : "Tắt"}</span>
      <span className="knob" />
    </button>
  );
}

/** Thanh trượt chỉ gửi lệnh khi thả tay (hoặc nhả phím), để không gửi hàng chục lệnh khi kéo. */
function LevelSlider({ value, disabled, onCommit }: { value: number; disabled: boolean; onCommit: (level: number) => void }) {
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
    <label className="slider">
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={local}
        disabled={disabled}
        onPointerDown={() => (dragging.current = true)}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        aria-label="Mức"
      />
      <span>{local}%</span>
    </label>
  );
}

function ColorPicker({ value, disabled, onCommit }: { value: string; disabled: boolean; onCommit: (color: string) => void }) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  // Ô chọn màu báo liên tục khi kéo, nên đợi người dùng dừng 400 ms mới gửi.
  useEffect(() => {
    if (local.toUpperCase() === value.toUpperCase()) return;
    const t = setTimeout(() => onCommit(local.toUpperCase()), 400);
    return () => clearTimeout(t);
  }, [local]);
  return (
    <label className="color">
      <span>Màu</span>
      <input type="color" value={local} disabled={disabled} onChange={(e) => setLocal(e.target.value)} />
      <code>{local.toUpperCase()}</code>
    </label>
  );
}

const DISPLAY_LINES = 4;
const DISPLAY_CHARS = 16;

function DisplayEditor({ text, disabled, onSend }: { text: string; disabled: boolean; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState(text);
  const lines = draft.split("\n");
  const tooLong = lines.length > DISPLAY_LINES || lines.some((l) => [...l.normalize("NFC")].length > DISPLAY_CHARS);
  return (
    <div className="display-editor">
      <pre className="oled" aria-label="Màn hình đang hiện">{text || " "}</pre>
      <details>
        <summary>Đổi chữ</summary>
        <textarea rows={DISPLAY_LINES} value={draft} disabled={disabled} aria-label="Chữ mới" onChange={(e) => setDraft(e.target.value)} />
        <div className="row">
        <span className={tooLong ? "danger" : "muted"}>
          Tối đa {DISPLAY_LINES} dòng, mỗi dòng {DISPLAY_CHARS} ký tự
        </span>
        <button disabled={disabled || tooLong} onClick={() => onSend(draft)}>
          Gửi
        </button>
        </div>
      </details>
    </div>
  );
}

function Reading({ value, unit, label }: { value: unknown; unit: string; label: string }) {
  return (
    <div className="reading">
      <strong>{typeof value === "number" ? `${value}${unit}` : "lỗi cảm biến"}</strong>
      <span>{label}</span>
    </div>
  );
}

const BINARY_LABELS: Record<string, [string, string]> = {
  motion: ["Có chuyển động", "Không có ai"],
  open: ["Đang mở", "Đang đóng"],
  raining: ["Đang mưa", "Không mưa"],
  pressed: ["Đang chạm", "Không chạm"],
};

function binaryLabel(field: string | undefined, value: unknown): string {
  const labels = BINARY_LABELS[field ?? ""];
  if (!labels || typeof value !== "boolean") return "Không rõ";
  return value ? labels[0] : labels[1];
}

const num = (v: unknown) => (typeof v === "number" ? v : 0);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
