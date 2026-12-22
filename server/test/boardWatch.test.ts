import { describe, expect, test } from "bun:test";
import { BoardWatch, DOWN_AFTER_SECONDS, SILENT_AFTER_SECONDS, WATCH_TICK_SECONDS } from "../src/services/boardWatch.ts";
import { flush, setup } from "./helpers.ts";

function start() {
  const ctx = setup();
  const watch = new BoardWatch({ domisen: ctx.domisen, clock: ctx.clock, timers: ctx.clock, log: ctx.log });
  const alertIds = () => ctx.domisen.snapshot().alerts.map((a) => a.id);
  const second = (n: number) => ctx.clock.advance(n * 1000);
  return { ...ctx, watch, alertIds, second };
}

describe("BoardWatch: silent board", () => {
  test("a board that just reported raises nothing", async () => {
    const { broker, watch, alertIds } = start();
    broker.receive("domisen/node/comfort/uptime", "10");
    await flush();
    await watch.check();
    expect(alertIds()).toEqual([]);
  });

  test(`online but silent for over ${SILENT_AFTER_SECONDS} seconds: alert, cleared by new uptime`, async () => {
    const { broker, watch, alertIds, second, domisen } = start();
    broker.receive("domisen/node/comfort/uptime", "10");
    await flush();
    second(SILENT_AFTER_SECONDS);
    await watch.check();
    expect(alertIds()).toEqual([]);
    second(1);
    await watch.check();
    expect(alertIds()).toEqual(["node-silent:comfort"]);
    const alert = domisen.snapshot().alerts[0]!;
    expect(alert.severity).toBe("warning");
    expect(alert.message).toContain("im lặng 31 giây");

    broker.receive("domisen/node/comfort/uptime", "50");
    await flush();
    await watch.check();
    expect(alertIds()).toEqual([]);
  });

  test("only the silent board is reported", async () => {
    const { broker, watch, alertIds, second } = start();
    broker.receive("domisen/node/comfort/uptime", "1");
    broker.receive("domisen/node/guard/uptime", "1");
    await flush();
    second(20);
    broker.receive("domisen/node/guard/uptime", "21");
    await flush();
    second(20);
    await watch.check();
    expect(alertIds()).toEqual(["node-silent:comfort"]);
  });

  test("a never seen (unknown) board is not reported", async () => {
    const { watch, alertIds, second } = start();
    second(3600);
    await watch.check();
    expect(alertIds()).toEqual([]);
  });

  test("an offline board is not reported as silent (it already has an alert)", async () => {
    const { broker, watch, alertIds, second } = start();
    broker.receive("domisen/node/comfort/status", "online");
    await flush();
    broker.receive("domisen/node/comfort/status", "offline");
    await flush();
    second(60);
    await watch.check();
    expect(alertIds()).toEqual(["node:comfort"]);
  });
});

describe("BoardWatch: board offline for long", () => {
  test(`offline for over ${DOWN_AFTER_SECONDS} seconds: raised to danger and logged once`, async () => {
    const { broker, watch, second, domisen, store } = start();
    broker.receive("domisen/node/guard/status", "offline");
    await flush();
    expect(domisen.snapshot().alerts[0]).toMatchObject({ id: "node:guard", severity: "warning" });

    second(DOWN_AFTER_SECONDS);
    await watch.check();
    expect(domisen.snapshot().alerts[0]).toMatchObject({ id: "node:guard", severity: "warning" });

    second(1);
    await watch.check();
    const alert = domisen.snapshot().alerts[0]!;
    expect(alert).toMatchObject({ id: "node:guard", severity: "alarm" });
    expect(alert.message).toContain("hơn 5 phút");

    second(60);
    await watch.check();
    await watch.check();
    const events = (await store.listEvents({ limit: 50 })).filter((e) => e.severity === "alarm" && e.kind === "node");
    expect(events).toHaveLength(1);
    expect(events[0]!.message).toBe("Board guard mất kết nối hơn 5 phút");
  });

  test("reconnecting clears the alert; the next outage is logged again", async () => {
    const { broker, watch, alertIds, second, store } = start();
    const downFor = async () => {
      broker.receive("domisen/node/guard/status", "offline");
      await flush();
      second(DOWN_AFTER_SECONDS + 1);
      await watch.check();
    };
    await downFor();
    broker.receive("domisen/node/guard/status", "online");
    await flush();
    await watch.check();
    expect(alertIds()).toEqual([]);
    await downFor();
    const logged = (await store.listEvents({ limit: 50 })).filter((e) => e.message === "Board guard mất kết nối hơn 5 phút");
    expect(logged).toHaveLength(2);
  });
});

describe("BoardWatch: runs on the clock", () => {
  test(`checks every ${WATCH_TICK_SECONDS} seconds until stopped`, async () => {
    const { broker, watch, alertIds, second } = start();
    watch.start();
    broker.receive("domisen/node/comfort/uptime", "1");
    await flush();
    for (let t = 0; t < SILENT_AFTER_SECONDS + WATCH_TICK_SECONDS; t += WATCH_TICK_SECONDS) {
      second(WATCH_TICK_SECONDS);
      await flush();
    }
    expect(alertIds()).toEqual(["node-silent:comfort"]);
    watch.stop();
  });
});

describe("lastSeen", () => {
  test("updated by uptime and online status, kept on offline status", async () => {
    const { broker, domisen, clock } = start();
    expect(domisen.snapshot().nodes.guard?.lastSeen).toBeNull();
    broker.receive("domisen/node/guard/uptime", "5");
    await flush();
    const seen = clock.now().toISOString();
    expect(domisen.snapshot().nodes.guard?.lastSeen).toBe(seen);
    clock.advance(60_000);
    broker.receive("domisen/node/guard/status", "offline");
    await flush();
    expect(domisen.snapshot().nodes.guard?.lastSeen).toBe(seen);
  });
});
