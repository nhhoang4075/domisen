// Thông báo đẩy: báo động gas, đột nhập... hiện trên điện thoại kể cả khi không mở trang.

import { useEffect, useState } from "react";
import { notify, reportError } from "../notify.ts";
import { currentPushEnv, currentSubscription, disablePush, enablePush, NoServiceWorkerError, pushSupport, sendTestPush, serverPushKey } from "../push.ts";
import { Panel, Row, Switch } from "../ui.tsx";

type State =
  | { kind: "checking" }
  | { kind: "unsupported" }
  | { kind: "insecure" }
  | { kind: "no-server" }
  | { kind: "no-worker" }
  | { kind: "denied" }
  | { kind: "off"; key: string }
  | { kind: "on"; key: string };

/** Lý do không bật được, nói ngắn. */
const REASONS: Partial<Record<State["kind"], string>> = {
  checking: "Đang kiểm tra...",
  unsupported: "Trình duyệt này chưa hỗ trợ. Trên iPhone, thêm Domisen vào Màn hình chính rồi mở từ đó (iOS 16.4 trở lên)",
  insecure: "Cần mở trang bằng https hoặc localhost (xem web/README.md)",
  "no-server": "Máy chủ chưa bật (thiếu VAPID_* trong server/.env)",
  "no-worker": "Service worker chưa chạy, thử tải lại trang",
  denied: "Trình duyệt đang chặn thông báo của trang này, cho phép lại trong cài đặt trình duyệt",
};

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
      else notify("Đã bật thông báo trên thiết bị này");
    });
  const sendTest = () =>
    run(async () => {
      const { delivered } = await sendTestPush();
      notify(delivered > 0 ? `Đã gửi thông báo thử tới ${delivered} thiết bị` : "Chưa có thiết bị nào nhận được", delivered > 0 ? "info" : "warning");
    });

  const on = state.kind === "on";
  const usable = state.kind === "on" || state.kind === "off";
  return (
    <Panel
      title="Thông báo"
      action={
        <button type="button" className="btn sm ghost" disabled={!on || busy} onClick={sendTest}>
          Gửi thử
        </button>
      }
    >
      <Row className="noline" icon="bell" tone={on ? "ok" : undefined} name="Nhận trên thiết bị này" sub={REASONS[state.kind] ?? "Báo động hiện cả khi đóng trang"}>
        <Switch on={on} label="Thông báo đẩy trên thiết bị này" disabled={!usable || busy} onChange={(next) => (next && state.kind === "off" ? turnOn(state.key) : run(disablePush))} />
      </Row>
    </Panel>
  );
}
