import { useState } from "react";
import { post } from "../api.ts";
import { setToken } from "../auth.ts";
import { notify, reportError } from "../notify.ts";
import { pinProblem } from "../pin.ts";
import { Row } from "../ui.tsx";

const EMPTY = { current: "", next: "", again: "" };

const FIELDS = [
  { key: "current", label: "PIN hiện tại", autoComplete: "current-password" },
  { key: "next", label: "PIN mới", autoComplete: "new-password" },
  { key: "again", label: "Nhập lại PIN mới", autoComplete: "new-password" },
] as const;

export function PinForm() {
  const [open, setOpen] = useState(false);
  const [pins, setPins] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const problem = pinProblem(pins.next, pins.again);
  const close = () => (setOpen(false), setPins(EMPTY));

  const save = async () => {
    setBusy(true);
    try {
      const { token, complete } = await post<{ token: string; complete: boolean }>("/api/pin", { current: pins.current, next: pins.next });
      setToken(token);
      notify(complete ? "Đã đổi PIN. Các thiết bị khác đã bị đăng xuất." : "Đã đổi PIN nhưng chưa xoá hết thiết bị cũ. Đăng xuất lại trong danh sách thiết bị.");
      close();
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Row name="Đổi PIN" sub="Các thiết bị khác sẽ phải nhập PIN mới">
        <button type="button" className="btn ghost sm" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
          {open ? "Huỷ" : "Đổi"}
        </button>
      </Row>
      {open && (
        <form
          className="pinform"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {FIELDS.map((f) => (
            <label key={f.key} className="field">
              {f.label}
              <input className="input" type="password" inputMode="numeric" autoComplete={f.autoComplete} maxLength={12} value={pins[f.key]} onChange={(e) => setPins({ ...pins, [f.key]: e.target.value })} />
            </label>
          ))}
          {problem && <p className="sub danger">{problem}</p>}
          <button className="btn soft" disabled={busy || !pins.current || !pins.next || !pins.again || problem !== undefined}>
            Lưu PIN mới
          </button>
        </form>
      )}
    </>
  );
}
