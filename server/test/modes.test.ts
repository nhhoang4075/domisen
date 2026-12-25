import { describe, expect, test } from "bun:test";
import { modeActions, parseModePayload } from "../src/core/modes.ts";
import { FixedRules } from "../src/services/fixedRules.ts";
import { HomeModes, MODE_KEY } from "../src/services/modes.ts";
import { flush, setup } from "./helpers.ts";

async function setupModes(savedMode?: string) {
  const ctx = setup();
  if (savedMode) await ctx.store.setSetting(MODE_KEY, savedMode);
  const modes = new HomeModes({ ...ctx, timers: ctx.clock });
  await modes.load();
  const rules = new FixedRules({ ...ctx, allowed: (r) => modes.allows(r) });
  await rules.load();
  ctx.domisen.use(modes);
  ctx.domisen.use(rules);
  const send = async (topic: string, state: object) => {
    ctx.broker.receive(`domisen/${topic}/state`, state);
    await flush();
  };
  const cmds = (id: string) => ctx.broker.sentTo(`domisen/${id}/cmd`);
  return { ...ctx, modes, send, cmds };
}

describe("reading domisen/mode/set", () => {
  test("accepts JSON and plain text, rejects unknown modes", () => {
    expect(parseModePayload('{"mode":"away"}')).toBe("away");
    expect(parseModePayload("sleep")).toBe("sleep");
    expect(parseModePayload(" guest\n")).toBe("guest");
    expect(parseModePayload('{"mode":"party"}')).toBeNull();
    expect(parseModePayload("{oops")).toBeNull();
  });
});

describe("modes", () => {
  test("at startup: loads the saved mode, retains it on domisen/mode/state, sends no device command", async () => {
    const { broker, domisen } = await setupModes("sleep");
    expect(broker.published).toEqual([{ topic: "domisen/mode/state", payload: '{"mode":"sleep"}', retain: true }]);
    expect(domisen.snapshot().mode).toBe("sleep");
  });

  test("defaults to home when nothing is saved", async () => {
    const { modes } = await setupModes();
    expect(modes.current()).toBe("home");
  });

  test("sleep: ceiling light off, night light 20%, door closed, good night text", async () => {
    const { modes, cmds, store, broker } = await setupModes();
    broker.clear();
    await modes.setMode("sleep", "web");
    expect(cmds("living/ceiling-light")).toEqual([{ on: false }]);
    expect(cmds("bedroom/night-light")).toEqual([{ on: true, level: 20 }]);
    expect(cmds("entrance/door")).toEqual([{ position: "closed" }]);
    expect(cmds("entrance/display")).toEqual([{ text: "Chúc ngủ ngon" }]);
    expect(broker.sentTo("domisen/mode/state")).toEqual([{ mode: "sleep" }]);
    expect(store.settings.get(MODE_KEY)).toBe("sleep");
    expect(store.events[0]?.message).toBe("Chế độ Đi ngủ (từ web)");
    expect(store.events[1]?.message).toBe("Chế độ (Đi ngủ): Đèn trần: tắt");
  });

  test("home, guest and away send the right commands", () => {
    expect(modeActions("home")).toEqual([
      { deviceId: "entrance/door", command: { position: "open" } },
      { deviceId: "entrance/display", command: { text: "Chào mừng\nvề nhà" } },
      { deviceId: "living/ceiling-light", command: { on: true, level: 80 } },
      { deviceId: "bedroom/night-light", command: { on: false } },
    ]);
    expect(modeActions("guest")).toContainEqual({ deviceId: "living/fan", command: { on: true, level: 60 } });
    const away = modeActions("away");
    for (const id of ["living/ceiling-light", "bedroom/night-light", "living/fan"]) {
      expect(away).toContainEqual({ deviceId: id, command: { on: false } });
    }
  });

  test("every mode command is valid", async () => {
    const { modes, store } = await setupModes();
    for (const mode of ["home", "sleep", "guest", "away"] as const) await modes.setMode(mode, "web");
    expect(store.events.filter((e) => e.kind === "command")).toHaveLength(
      ["home", "sleep", "guest", "away"].reduce((n, m) => n + modeActions(m as never).length, 0),
    );
  });

  test("mode can be changed over MQTT domisen/mode/set", async () => {
    const { broker, modes } = await setupModes();
    broker.receive("domisen/mode/set", '{"mode":"guest"}');
    await flush();
    expect(modes.current()).toBe("guest");
    broker.receive("domisen/mode/set", "party");
    await flush();
    expect(modes.current()).toBe("guest");
  });

  test("home: door closes after 10 seconds unless the user controls it", async () => {
    const { modes, cmds, clock, domisen } = await setupModes();
    await modes.setMode("home", "web");
    clock.advance(9_999);
    expect(cmds("entrance/door")).toEqual([{ position: "open" }]);
    clock.advance(1);
    await flush();
    expect(cmds("entrance/door")).toEqual([{ position: "open" }, { position: "closed" }]);

    await modes.setMode("home", "web");
    await domisen.sendCommand("entrance/door", { position: "open" }, "web");
    clock.advance(60_000);
    await flush();
    expect(cmds("entrance/door")).toEqual([{ position: "open" }, { position: "closed" }, { position: "open" }, { position: "open" }]);
  });

  test("sleep does not turn the ceiling light on in the dark; away does not start the fan", async () => {
    const { modes, send, cmds, broker } = await setupModes();
    await modes.setMode("sleep", "web");
    broker.clear();
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(cmds("living/ceiling-light")).toEqual([]);
    await modes.setMode("away", "web");
    broker.clear();
    await send("living/climate", { temp: 35, humidity: 60 });
    expect(cmds("living/fan")).toEqual([]);
  });
});

describe("door cards", () => {
  test("registered card: logged and enters home mode (door opens)", async () => {
    const { send, store, modes, cmds } = await setupModes("away");
    await store.saveCard("A3F2197C", "Hoàng");
    await send("entrance/card-reader", { uid: "A3F2197C" });
    expect(modes.current()).toBe("home");
    expect(cmds("entrance/door")[0]).toEqual({ position: "open" });
    expect(store.events.map((e) => e.message)).toContain('Quẹt thẻ đã đăng ký "Hoàng" ở cửa');
    expect(store.events.map((e) => e.message)).toContain("Chế độ Về nhà (quẹt thẻ)");
  });

  test("unknown card: alert, shows the invalid card text for 5 seconds, door stays closed", async () => {
    const { send, store, modes, cmds, clock } = await setupModes("away");
    await send("entrance/display", { text: "Vắng nhà" });
    await send("entrance/card-reader", { uid: "DEADBEEF" });
    expect(modes.current()).toBe("away");
    expect(cmds("entrance/door")).toEqual([]);
    expect(store.events.find((e) => e.kind === "card")).toMatchObject({ severity: "warning", message: "Quẹt thẻ lạ DEADBEEF ở cửa" });
    expect(modes.unknownCard()?.uid).toBe("DEADBEEF");
    expect(cmds("entrance/display")).toEqual([{ text: "Thẻ không\nhợp lệ" }]);
    clock.advance(5_000);
    await flush();
    expect(cmds("entrance/display")).toEqual([{ text: "Thẻ không\nhợp lệ" }, { text: "Vắng nhà" }]);
  });

  test("unknown card twice within 5 seconds: the screen still goes back to the earlier text", async () => {
    const { send, cmds, clock } = await setupModes("away");
    await send("entrance/display", { text: "Vắng nhà" });
    await send("entrance/card-reader", { uid: "DEADBEEF" });
    await send("entrance/display", { text: "Thẻ không\nhợp lệ" });
    clock.advance(2_000);
    await send("entrance/card-reader", { uid: "DEADBEEF" });
    clock.advance(3_000);
    await flush();
    expect(cmds("entrance/display").at(-1)).toEqual({ text: "Thẻ không\nhợp lệ" });
    clock.advance(2_000);
    await flush();
    expect(cmds("entrance/display").at(-1)).toEqual({ text: "Vắng nhà" });
  });
});

describe("away alarm", () => {
  test("opening a window after the 10 second delay: buzzer, red alert, alarm log", async () => {
    const { modes, send, cmds, clock, domisen, store } = await setupModes();
    await send("bedroom/window", { open: false });
    await modes.setMode("away", "web");
    clock.advance(10_000);
    await send("bedroom/window", { open: true });
    expect(cmds("house/alarm")).toEqual([{ on: true }]);
    expect(domisen.snapshot().alerts).toMatchObject([{ id: "intrusion", severity: "alarm", message: "Đột nhập khi vắng nhà: cửa sổ phòng ngủ mở" }]);
    expect(store.events.some((e) => e.kind === "intrusion" && e.severity === "alarm")).toBe(true);
  });

  test("no alarm when not away", async () => {
    const { send, cmds } = await setupModes();
    await send("bedroom/window", { open: true });
    expect(cmds("house/alarm")).toEqual([]);
  });

  test("coming home by card disarms: clears the alert and stops the buzzer", async () => {
    const { modes, send, cmds, clock, domisen, store } = await setupModes();
    await store.saveCard("A3F2197C", "Hoàng");
    await modes.setMode("away", "web");
    clock.advance(10_000);
    await send("bedroom/window", { open: true });
    await send("entrance/card-reader", { uid: "A3F2197C" });
    expect(cmds("house/alarm")).toEqual([{ on: true }, { on: false }]);
    expect(domisen.snapshot().alerts).toEqual([]);
  });

  test("disarming during a gas alarm keeps the buzzer on", async () => {
    const { modes, send, cmds, clock } = await setupModes();
    await modes.setMode("away", "web");
    clock.advance(10_000);
    await send("bedroom/window", { open: true });
    await send("kitchen/gas", { ppm_raw: 1900, alarm: true });
    await modes.setMode("home", "web");
    expect(cmds("house/alarm")).toEqual([{ on: true }]);
  });

  test("arming with a window open notes it in the log", async () => {
    const { modes, send, store } = await setupModes();
    await send("bedroom/window", { open: true });
    await modes.setMode("away", "web");
    expect(store.events.map((e) => e.message)).toContain("Cửa sổ phòng ngủ đang mở lúc bật Vắng nhà");
  });
});

describe("gas leak simulation", () => {
  test("on: demo alert, buzzer and exhaust fan; off: clears and stops both", async () => {
    const { modes, cmds, domisen } = await setupModes();
    await modes.simulateGas(true);
    expect(domisen.snapshot().alerts).toMatchObject([{ id: "gas-demo", severity: "alarm" }]);
    expect(cmds("house/alarm")).toEqual([{ on: true }]);
    expect(cmds("kitchen/exhaust-fan")).toEqual([{ on: true }]);
    await modes.simulateGas(false);
    expect(domisen.snapshot().alerts).toEqual([]);
    expect(cmds("kitchen/exhaust-fan")).toEqual([{ on: true }, { on: false }]);
  });
});
