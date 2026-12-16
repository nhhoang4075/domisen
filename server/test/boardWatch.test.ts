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

describe("BoardWatch: board im lặng", () => {
  test("board mới gửi tin thì không báo gì", async () => {
    const { broker, watch, alertIds } = start();
    broker.receive("domisen/node/comfort/uptime", "10");
    await flush();
    await watch.check();
    expect(alertIds()).toEqual([]);
  });

  test(`online nhưng im lặng quá ${SILENT_AFTER_SECONDS} giây: báo, có uptime mới thì tắt`, async () => {
    const { broker, watch, alertIds, second, domisen } = start();
    broker.receive("domisen/node/comfort/uptime", "10");
    await flush();
    second(SILENT_AFTER_SECONDS);
    await watch.check();
    expect(alertIds()).toEqual([]); // đúng 30 giây thì chưa báo, phải quá.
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

  test("chỉ board im lặng bị báo, board kia vẫn bình thường", async () => {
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

  test("board chưa từng thấy (unknown) thì không báo", async () => {
    const { watch, alertIds, second } = start();
    second(3600);
    await watch.check();
    expect(alertIds()).toEqual([]);
  });

  test("board offline thì không báo 'im lặng' (đã có cảnh báo mất kết nối)", async () => {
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

describe("BoardWatch: board mất kết nối lâu", () => {
  test(`offline quá ${DOWN_AFTER_SECONDS} giây: nâng lên mức nguy hiểm, ghi nhật ký một lần`, async () => {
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

  test("board nối lại thì cảnh báo mất; mất lần sau lại ghi nhật ký lần nữa", async () => {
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

describe("BoardWatch: chạy theo đồng hồ", () => {
  test(`tự xét mỗi ${WATCH_TICK_SECONDS} giây, dừng thì thôi`, async () => {
    const { broker, watch, alertIds, second } = start();
    watch.start();
    broker.receive("domisen/node/comfort/uptime", "1");
    await flush();
    // FakeClock chạy hẹn giờ tới đâu thì dừng, và lần hẹn tiếp theo được đặt sau một nhịp bất đồng bộ.
    for (let t = 0; t < SILENT_AFTER_SECONDS + WATCH_TICK_SECONDS; t += WATCH_TICK_SECONDS) {
      second(WATCH_TICK_SECONDS);
      await flush();
    }
    expect(alertIds()).toEqual(["node-silent:comfort"]);
    watch.stop();
  });
});

describe("lastSeen", () => {
  test("uptime và status online cập nhật, status offline thì giữ lần thấy cuối", async () => {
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
