import { describe, expect, test } from "bun:test";
import { cmdTopic, MODE_SET, MODE_STATE, nodeStatusTopic, parseTopic, stateTopic } from "../src/core/topics.ts";

describe("topics (docs/mqtt-topics.md)", () => {
  test("builds device topics from room and device", () => {
    expect(stateTopic("living/ceiling-light")).toBe("domisen/living/ceiling-light/state");
    expect(cmdTopic("living/ceiling-light")).toBe("domisen/living/ceiling-light/cmd");
    expect(nodeStatusTopic("guard")).toBe("domisen/node/guard/status");
    expect(MODE_SET).toBe("domisen/mode/set");
    expect(MODE_STATE).toBe("domisen/mode/state");
  });

  test("splits device topics", () => {
    expect(parseTopic("domisen/kitchen/gas/state")).toEqual({ kind: "device", deviceId: "kitchen/gas", channel: "state" });
    expect(parseTopic("domisen/living/fan/error")).toEqual({ kind: "device", deviceId: "living/fan", channel: "error" });
    expect(parseTopic("domisen/entrance/door/cmd")).toEqual({ kind: "device", deviceId: "entrance/door", channel: "cmd" });
  });

  test("splits board and mode topics", () => {
    expect(parseTopic("domisen/node/comfort/status")).toEqual({ kind: "node", board: "comfort", channel: "status" });
    expect(parseTopic("domisen/node/guard/uptime")).toEqual({ kind: "node", board: "guard", channel: "uptime" });
    expect(parseTopic("domisen/mode/set")).toEqual({ kind: "mode", channel: "set" });
  });

  test("ignores unknown topics", () => {
    for (const t of ["home/living/light/state", "domisen/living/light", "domisen/Living/light/state", "domisen/a/b/c/state", "domisen/living/light/foo", "domisen/node/guard/foo", "domisen/mode/x"]) {
      expect(parseTopic(t)).toBeNull();
    }
  });
});
