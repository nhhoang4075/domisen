// Bật thông báo đẩy: báo động gas, đột nhập... hiện trên điện thoại kể cả khi không mở trang.

import { useEffect, useState } from "react";
import { notify, reportError } from "../notify.ts";
import { currentPushEnv, currentSubscription, disablePush, enablePush, NoServiceWorkerError, pushSupport, sendTestPush, serverPushKey } from "../push.ts";

type State =
  | { kind: "checking" }
  | { kind: "unsupported" }
  | { kind: "insecure" }
  | { kind: "no-server" }
  | { kind: "no-worker" }
  | { kind: "denied" }
  | { kind: "off"; key: string }
  | { kind: "on"; key: string };

export function PushPanel() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const support = pushSupport(currentPushEnv());
    if (support !== "ok") return setState({ kind: support });
    const key = await serverPushKey();
    if (!key) return setState({ kind: "no-server" });
    if (Notification.permission === "denied") return setState({ kind: "denied" });
    try {
      setState({ kind: (await currentSubscription()) ? "on" : "off", key });
    } catch (e) {
      if (e instanceof NoServiceWorkerError) return setState({ kind: "no-worker" });
      throw e;
    }
  };
  useEffect(() => {
    refresh().catch(reportError);
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
      refresh().catch(reportError);
    }
  };

  const turnOn = (key: string) =>
    run(async () => {
      if ((await enablePush(key)) === "denied") notify("Bạn đã không cho phép thông báo. Muốn bật lại, vào cài đặt trình duyệt của trang này.", "warning");
      else notify("Đã bật thông báo đẩy trên thiết bị này");
    });
  const sendTest = () =>
    run(async () => {
      const { delivered } = await sendTestPush();
      notify(delivered > 0 ? `Đã gửi thông báo thử tới ${delivered} thiết bị` : "Chưa có thiết bị nào nhận được", delivered > 0 ? "info" : "warning");
    });

  return (
    <section className="card push-panel">
      <h2>Thông báo về điện thoại</h2>
      <p className="muted">Báo động (gas, đột nhập, board mất kết nối lâu) hiện trên thiết bị này kể cả khi không mở trang.</p>
      {state.kind === "checking" && <p className="muted">Đang kiểm tra...</p>}
      {state.kind === "unsupported" && <p className="muted">Trình duyệt này không hỗ trợ thông báo đẩy. Trên iPhone, hãy thêm Domisen vào Màn hình chính rồi mở từ đó (iOS 16.4 trở lên).</p>}
      {state.kind === "insecure" && <p className="muted">Thông báo đẩy cần mở trang bằng https (hoặc localhost). Xem web/README.md, mục "Cài lên điện thoại".</p>}
      {state.kind === "no-server" && <p className="muted">Server chưa bật thông báo đẩy (thiếu VAPID_* trong server/.env).</p>}
      {state.kind === "no-worker" && <p className="muted">Service worker chưa chạy nên chưa bật được thông báo. Tải lại trang; nếu vẫn vậy, kiểm tra server có phục vụ /sw.js không.</p>}
      {state.kind === "denied" && <p className="muted">Trình duyệt đang chặn thông báo của trang này. Vào cài đặt trình duyệt để cho phép, rồi tải lại trang.</p>}
      {state.kind === "off" && (
        <button className="primary" disabled={busy} onClick={() => turnOn(state.key)}>
          Bật thông báo trên thiết bị này
        </button>
      )}
      {state.kind === "on" && (
        <div className="row">
          <span className="badge good">Đã bật trên thiết bị này</span>
          <button disabled={busy} onClick={sendTest}>
            Gửi thử
          </button>
          <button disabled={busy} onClick={() => run(disablePush)}>
            Tắt
          </button>
        </div>
      )}
    </section>
  );
}
