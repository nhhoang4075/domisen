// Cổng vào: hỏi server có khóa PIN không, có thì bắt nhập PIN rồi mới vẽ trang chính.

import { useCallback, useEffect, useState } from "react";
import { App } from "./App.tsx";
import { api, ApiError } from "./api.ts";
import { getToken, onAccessLost } from "./auth.ts";
import { Login } from "./components/Login.tsx";
import { Logo } from "./logo.tsx";

type Gate = "checking" | "login" | "open" | "down";

/** Server có đòi PIN không, và token đang giữ còn dùng được không. */
export async function checkGate(): Promise<"login" | "open"> {
  const { required } = await api<{ required: boolean }>("/api/auth");
  if (!required) return "open";
  if (!getToken()) return "login";
  try {
    await api("/api/state");
    return "open";
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return "login";
    throw e;
  }
}

export function Root() {
  const [gate, setGate] = useState<Gate>("checking");

  const check = useCallback(() => {
    setGate("checking");
    checkGate()
      .then(setGate)
      .catch(() => setGate("down"));
  }, []);

  useEffect(() => {
    check();
    return onAccessLost(() => setGate("login"));
  }, [check]);

  if (gate === "open") return <App />;
  if (gate === "login") return <Login onUnlocked={() => setGate("open")} />;
  return (
    <main className="lock">
      <div className="lockcard" role="status">
        <Logo size={56} />
        <h1>Domisen</h1>
        {gate === "checking" ? (
          <p className="sub">Đang nối máy chủ...</p>
        ) : (
          <>
            <p className="err">Không nối được máy chủ. Máy chủ còn chạy không?</p>
            <button type="button" className="btn ink" onClick={check}>
              Thử lại
            </button>
          </>
        )}
      </div>
    </main>
  );
}
