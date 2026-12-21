// Màn nhập PIN, hiện khi server có đặt ACCESS_PIN và máy này chưa có token (hoặc token hết hạn).
// Bàn phím số tự vẽ cho điện thoại; trên máy tính gõ phím số cũng được. PIN dài bao nhiêu cũng được, bấm "Mở" để gửi.

import { useEffect, useState } from "react";
import { ApiError, post } from "../api.ts";
import { setToken } from "../auth.ts";
import { Icon } from "../icons.tsx";
import { Logo } from "../logo.tsx";

const MAX_PIN = 12;

export function Login({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const submit = async (value = pin) => {
    if (!value || busy) return;
    setBusy(true);
    setError("");
    try {
      const { token } = await post<{ token: string }>("/api/login", { pin: value });
      setToken(token);
      setPin("");
      onUnlocked();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng nhập được");
      setPin("");
      setShake(true);
      setTimeout(() => setShake(false), 350);
    } finally {
      setBusy(false);
    }
  };

  const press = (digit: string) => setPin((p) => (p.length < MAX_PIN ? p + digit : p));
  const erase = () => setPin((p) => p.slice(0, -1));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") erase();
      else if (e.key === "Enter") void submit();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  return (
    <main className="lock">
      <div className="lockcard">
        <Logo size={56} />
        <h1>Nhập PIN</h1>
        <p className="sub">Để điều khiển nhà</p>
        <div className={`pins ${shake ? "shake" : ""}`} aria-label={`Đã nhập ${pin.length} số`} role="img">
          {Array.from({ length: Math.max(6, pin.length) }, (_, i) => (
            <i key={i} className={i < pin.length ? "f" : ""} />
          ))}
        </div>
        <div className="err" role="alert">
          {error}
        </div>
        <div className="pad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
            <button key={n} type="button" onClick={() => press(n)}>
              {n}
            </button>
          ))}
          <button type="button" aria-label="Xoá một số" onClick={erase}>
            <Icon name="back" size={20} />
          </button>
          <button type="button" onClick={() => press("0")}>
            0
          </button>
          <button type="button" className="go" disabled={busy || !pin} onClick={() => void submit()}>
            {busy ? "..." : "Mở"}
          </button>
        </div>
      </div>
    </main>
  );
}
