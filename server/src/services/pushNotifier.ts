import { alertPayload, type PushPayload } from "../core/push.ts";
import type { Logger, PushSender, Store } from "../core/ports.ts";
import type { PushSubscription } from "../core/types.ts";
import type { Domisen } from "./domisen.ts";

export interface PushNotifierDeps {
  domisen: Domisen;
  store: Store;
  sender: PushSender;
  log: Logger;
}

export class PushNotifier {
  private readonly announced = new Set<string>();
  private unsubscribe: (() => void) | undefined;

  constructor(private readonly deps: PushNotifierDeps) {}

  start(): void {
    for (const a of this.deps.domisen.alerts.list()) if (a.severity === "alarm") this.announced.add(a.id);
    this.unsubscribe = this.deps.domisen.subscribe((message) => {
      if (message.type !== "alerts") return;
      const alarms = message.alerts.filter((a) => a.severity === "alarm");
      const ids = new Set(alarms.map((a) => a.id));
      for (const id of [...this.announced]) if (!ids.has(id)) this.announced.delete(id);
      for (const alert of alarms) {
        if (this.announced.has(alert.id)) continue;
        this.announced.add(alert.id);
        this.broadcast(alertPayload(alert)).catch((e) => this.deps.log.error("Could not send push notification", e));
      }
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  async broadcast(payload: PushPayload, recipients?: PushSubscription[]): Promise<number> {
    const { store, sender, log } = this.deps;
    const text = JSON.stringify(payload);
    let delivered = 0;
    for (const subscription of recipients ?? (await store.listPushSubscriptions())) {
      const result = await sender.send(subscription, text);
      if (result.ok) {
        delivered++;
      } else if (result.gone) {
        await store.removePushSubscription(subscription.endpoint);
      } else {
        log.warn(`Could not send push notification: ${result.error}`);
      }
    }
    return delivered;
  }
}
