import { describe, expect, test } from "bun:test";
import { linePath, nearest, niceTicks, scales, tickDecimals, timeTicks } from "../src/chart.ts";
import { reconnectDelay } from "../src/useHouse.ts";

describe("chart", () => {
  test("round tick steps cover the data range", () => {
    expect(niceTicks(26.3, 31.8)).toEqual([26, 28, 30, 32]);
    expect(niceTicks(55, 72)).toEqual([55, 60, 65, 70, 75]);
    expect(niceTicks(30, 30)).toEqual([29, 29.5, 30, 30.5, 31]);
  });

  test("a null reading breaks the line", () => {
    const pts = [
      { t: 0, v: 1 },
      { t: 1, v: null },
      { t: 2, v: 2 },
      { t: 3, v: 3 },
    ];
    expect(linePath(pts, (t) => t * 10, (v) => v)).toBe("M0.0,1.0M20.0,2.0L30.0,3.0");
  });

  test("the first point sits at the left edge, the last at the right", () => {
    const box = { width: 100, height: 50, left: 10, right: 10, top: 5, bottom: 5 };
    const { x, y, ticks } = scales([{ t: 0, v: 20 }, { t: 60, v: 30 }], box);
    expect([x(0), x(60)]).toEqual([10, 90]);
    expect(y(ticks[0]!)).toBe(45);
    expect(y(ticks[ticks.length - 1]!)).toBe(5);
  });

  test("nearest point to the cursor, skipping missing ones", () => {
    expect(nearest([{ t: 0, v: 1 }, { t: 10, v: null }, { t: 20, v: 3 }], 11)).toEqual({ t: 20, v: 3 });
  });
});

test("reconnects the WebSocket after 1, 2, 4, then at most 5 seconds", () => {
  expect([0, 1, 2, 3, 10].map(reconnectDelay)).toEqual([1000, 2000, 4000, 5000, 5000]);
});

describe("axis labels", () => {
  test("tick labels stay distinct when the readings barely differ", () => {
    for (const [min, max] of [[27.5, 27.5], [65, 65], [2310, 2310], [27.1, 27.4]] as const) {
      const ticks = niceTicks(min, max);
      const labels = ticks.map((v) => v.toFixed(tickDecimals(ticks)));
      expect(new Set(labels).size).toBe(ticks.length);
    }
  });

  test("whole steps need no decimals", () => {
    expect(tickDecimals(niceTicks(400, 1200))).toBe(0);
  });

  test("five time labels over a span, one when every reading shares a time", () => {
    expect(timeTicks(0, 400)).toEqual([0, 100, 200, 300, 400]);
    expect(timeTicks(1000, 1000)).toEqual([1000]);
  });
});
