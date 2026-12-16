// Màn nhập PIN, hiện khi server có đặt ACCESS_PIN và máy này chưa có token (hoặc token hết hạn).

import { useState, type FormEvent } from "react";
import { ApiError, post } from "../api.ts";
import { setToken } from "../auth.ts";

export function Login({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pin || busy) return;
    setBusy(true);
    setError("");
    try {
      const { token } = await post<{ token: string }>("/api/login", { pin });
      setToken(token);
      setPin("");
      onUnlocked();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không đăng nhập được");
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <h1>Domisen</h1>
        <p className="muted">Nhập PIN để điều khiển nhà.</p>
        <label>
          PIN
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
          />
        </label>
        {error && (
          <p id="login-error" className="login-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy || !pin}>
          {busy ? "Đang kiểm tra..." : "Mở khóa"}
        </button>
      </form>
    </main>
  );
}
