import { describe, expect, test } from "bun:test";
import { applyMessage, boardOnline, EMPTY_VIEW, MAX_EVENTS, mergeEvents } from "../src/houseState.ts";
import type { HouseEvent } from "../src/shared.ts";

const event = (id: number): HouseEvent => ({ id, at: "2026-12-14T10:00:00Z", kind: "command", severity: "info", deviceId: null, message: `e${id}`, data: null });

describe("house state from WebSocket messages", () => {
  test("a snapshot replaces everything, a device message changes one device", () => {
    let v = applyMessage(EMPTY_VIEW, {
      type: "snapshot",
      devices: { "living/fan": { state: { on: false, level: 0 }, at: "t0" } },
      nodes: { comfort: { status: "online", uptime: 5, at: "t0", lastSeen: "t0" } },
      alerts: [],
      mode: "sleep",
    });
    v = applyMessage(v, { type: "device", deviceId: "living/ceiling-light", state: { on: true, level: 80 }, at: "t1" });
    expect(v.devices["living/fan"]?.state).toEqual({ on: false, level: 0 });
    expect(v.devices["living/ceiling-light"]?.state).toEqual({ on: true, level: 80 });
    expect(v.mode).toBe("sleep");
    expect(boardOnline(v, "comfort")).toBe(true);
    expect(boardOnline(v, "guard")).toBe(false);
  });

  test("node, alerts, mode, card", () => {
    let v = applyMessage(EMPTY_VIEW, { type: "node", board: "guard", node: { status: "offline", uptime: null, at: "t", lastSeen: null } });
    v = applyMessage(v, { type: "alerts", alerts: [{ id: "gas", severity: "alarm", message: "Có gas", since: "t" }] });
    v = applyMessage(v, { type: "mode", mode: "away" });
    v = applyMessage(v, { type: "card", uid: "A3F2", known: false, name: null, at: "t" });
    expect(v.nodes.guard?.status).toBe("offline");
    expect(v.alerts.map((a) => a.id)).toEqual(["gas"]);
    expect(v.mode).toBe("away");
    expect(v.lastCard).toEqual({ uid: "A3F2", known: false, name: null, at: "t" });
  });

  test("log: newest first, deduplicated, at most MAX_EVENTS rows", () => {
    expect(mergeEvents([event(2), event(1)], [event(3), event(2)]).map((e) => e.id)).toEqual([3, 2, 1]);
    const many = Array.from({ length: MAX_EVENTS + 10 }, (_, i) => event(i + 1));
    const merged = mergeEvents([], many);
    expect(merged).toHaveLength(MAX_EVENTS);
    expect(merged[0]?.id).toBe(MAX_EVENTS + 10);
    expect(applyMessage(EMPTY_VIEW, { type: "event", event: event(7) }).events.map((e) => e.id)).toEqual([7]);
  });
});
