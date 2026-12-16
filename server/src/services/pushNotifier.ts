// Gửi thông báo đẩy về điện thoại khi có cảnh báo mức nguy hiểm (gas, đột nhập, board mất kết nối lâu...).
// Mỗi cảnh báo chỉ báo một lần lúc nó bật; tắt rồi bật lại thì báo lại. Cảnh báo mức thường chỉ hiện trên web.

import { alertPayload, type PushPayload } from "../core/push.ts";
import type { Logger, PushSender, Store } from "../core/ports.ts";
import type { Domisen } from "./domisen.ts";

export interface PushNotifierDeps {
  domisen: Domisen;
  store: Store;
  sender: PushSender;
  log: Logger;
}

export class PushNotifier {
  /** Cảnh báo nguy hiểm đã báo và còn đang bật. */
  private readonly announced = new Set<string>();
  private unsubscribe: (() => void) | undefined;

  constructor(private readonly deps: PushNotifierDeps) {}

  start(): void {
    // Cảnh báo đang bật lúc server khởi động coi như đã báo, tránh báo lại mỗi lần khởi động.
    for (const a of this.deps.domisen.alerts.list()) if (a.severity === "alarm") this.announced.add(a.id);
    this.unsubscribe = this.deps.domisen.subscribe((message) => {
      if (message.type !== "alerts") return;
      const alarms = message.alerts.filter((a) => a.severity === "alarm");
      const ids = new Set(alarms.map((a) => a.id));
      for (const id of [...this.announced]) if (!ids.has(id)) this.announced.delete(id);
      for (const alert of alarms) {
        if (this.announced.has(alert.id)) continue;
        this.announced.add(alert.id);
        this.broadcast(alertPayload(alert)).catch((e) => this.deps.log.error("Lỗi khi gửi thông báo đẩy", e));
      }
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  /** Gửi tới mọi thiết bị đã bật. Thiết bị đã hủy đăng ký (gone) thì xóa luôn. Trả số thiết bị nhận được. */
  async broadcast(payload: PushPayload): Promise<number> {
    const { store, sender, log } = this.deps;
    const text = JSON.stringify(payload);
    let delivered = 0;
    for (const subscription of await store.listPushSubscriptions()) {
      const result = await sender.send(subscription, text);
      if (result.ok) {
        delivered++;
      } else if (result.gone) {
        await store.removePushSubscription(subscription.endpoint);
      } else {
        log.warn(`Không gửi được thông báo đẩy: ${result.error}`);
      }
    }
    return delivered;
  }
}
