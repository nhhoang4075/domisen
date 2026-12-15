// Ô điều khiển một thiết bị. Mỗi loại thiết bị (DeviceKind) có điều khiển riêng, lệnh giống docs/mqtt-topics.md.
// Lệnh được kiểm tra bằng đúng hàm của server trước khi gửi, sai thì báo ngay không cần gọi server.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sendCommand } from "../api.ts";
import { ask, commandConfirm } from "../confirm.ts";
import { notify, reportError } from "../notify.ts";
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
  if (!ask(commandConfirm(deviceId, command))) return;
  // Đánh dấu chờ trước khi gọi server: board trong mạng nhà có thể trả state trước cả câu trả lời HTTP.
  startPending(deviceId, reportLate);
  sendCommand(deviceId, checked.command).catch((error) => {
    settlePending(deviceId);
    reportError(error);
  });
}

/** Trạng thái lệnh đang chờ của một thiết bị, tự vẽ lại khi đổi. */
export function usePending(deviceId: string): PendingStatus | undefined {
  useSyncExternalStore(subscribePending, pendingVersion, pendingVersion);
  return pendingStatus(deviceId);
}

export const PENDING_LABEL: Record<PendingStatus, string> = { waiting: "đang gửi...", late: "board chưa trả lời" };

export function DeviceCard({ device, snapshot, online }: Props) {
  const state = snapshot?.state;
  const pending = usePending(device.id);
  return (
    <article className={`card device ${online ? "" : "offline"}`} aria-label={device.label} aria-busy={pending === "waiting"}>
      <header>
        <span className="num">{device.number}</span>
        <h3>{device.label}</h3>
        {!online && <span className="badge muted">board mất kết nối</span>}
        {online && pending && <span className={`badge ${pending === "late" ? "warning" : "pending"}`}>{PENDING_LABEL[pending]}</span>}
      </header>
      {state ? <Body device={device} state={state} disabled={!online} /> : <p className="muted">Chưa có dữ liệu</p>}
    </article>
  );
}

function Body({ device, state, disabled }: { device: DeviceInfo; state: Record<string, unknown>; disabled: boolean }) {
  const id = device.id;
  switch (device.kind) {
    case "dimmer":
      return (
        <>
          <Toggle on={state.on === true} disabled={disabled} onChange={(on) => send(id, { on })} />
          <LevelSlider value={num(state.level)} disabled={disabled} onCommit={(level) => send(id, { on: level > 0, level })} />
        </>
      );
    case "switch":
      return <Toggle on={state.on === true} disabled={disabled} onChange={(on) => send(id, { on })} />;
    case "position":
      return (
        <div className="segmented" role="group">
          {(device.positions ?? []).map((p) => (
            <button key={p} className={state.position === p ? "active" : ""} disabled={disabled} onClick={() => send(id, { position: p })}>
              {capitalize(positionLabel(p))}
            </button>
          ))}
        </div>
      );
    case "color-light":
      return (
        <>
          <Toggle on={state.on === true} disabled={disabled} onChange={(on) => send(id, { on })} />
          <ColorPicker value={typeof state.color === "string" ? state.color : "#FFFFFF"} disabled={disabled} onCommit={(color) => send(id, { on: true, color })} />
          <LevelSlider value={num(state.level)} disabled={disabled} onCommit={(level) => send(id, { on: level > 0, level })} />
        </>
      );
    case "display":
      return <DisplayEditor text={typeof state.text === "string" ? state.text : ""} disabled={disabled} onSend={(text) => send(id, { text })} />;
    case "climate":
      return (
        <div className="readings">
          <Reading value={state.temp} unit="°C" label="Nhiệt độ" />
          <Reading value={state.humidity} unit="%" label="Độ ẩm" />
        </div>
      );
    case "gas":
      return (
        <div className="readings">
          <span className={`badge ${state.alarm === true ? "alarm" : "good"}`}>{state.alarm === true ? "Có gas" : "Bình thường"}</span>
          <Reading value={state.ppm_raw} unit="" label="Số đo thô" />
        </div>
      );
    case "light-sensor":
      return (
        <div className="readings">
          <span className="badge">{state.dark === true ? "Trời tối" : state.dark === false ? "Trời sáng" : "Không rõ"}</span>
          <Reading value={state.light_raw} unit="" label="Số đo thô" />
        </div>
      );
    case "binary": {
      const value = state[device.field ?? ""];
      return <span className={`badge ${value === true ? "on" : ""}`}>{binaryLabel(device.field, value)}</span>;
    }
    case "card-reader":
      return <p className="muted">Thẻ quẹt gần nhất: {typeof state.uid === "string" ? <code>{state.uid}</code> : "chưa có"}</p>;
  }
}

function Toggle({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  return (
    <button className={`toggle ${on ? "on" : ""}`} role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="knob" />
      {on ? "Đang bật" : "Đang tắt"}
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
      <span>Mức {local}%</span>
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
      />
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
      <textarea rows={DISPLAY_LINES} value={draft} disabled={disabled} onChange={(e) => setDraft(e.target.value)} />
      <div className="row">
        <span className={tooLong ? "danger" : "muted"}>
          Tối đa {DISPLAY_LINES} dòng, mỗi dòng {DISPLAY_CHARS} ký tự
        </span>
        <button disabled={disabled || tooLong} onClick={() => onSend(draft)}>
          Gửi
        </button>
      </div>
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
