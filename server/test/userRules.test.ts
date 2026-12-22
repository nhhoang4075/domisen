import { describe, expect, test } from "bun:test";
import { checkRule, conditionHolds } from "../src/core/userRules.ts";
import { HomeModes } from "../src/services/modes.ts";
import { COOLDOWN_SECONDS, TIME_CHECK_SECONDS, UserRules } from "../src/services/userRules.ts";
import { flush, setup } from "./helpers.ts";

const utcMinute = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

async function setupRules() {
  const ctx = setup();
  const modes = new HomeModes({ ...ctx, timers: ctx.clock });
  await modes.load();
  const rules = new UserRules({
    ...ctx,
    timers: ctx.clock,
    setMode: (mode) => modes.setMode(mode, "rule"),
    minuteOfDay: utcMinute,
  });
  await rules.load();
  ctx.domisen.use(modes);
  ctx.domisen.use(rules);
  ctx.broker.clear();
  const send = async (topic: string, state: object, retained = false) => {
    ctx.broker.receive(`domisen/${topic}/state`, state, retained);
    await flush();
  };
  const cmds = (id: string) => ctx.broker.sentTo(`domisen/${id}/cmd`);
  return { ...ctx, modes, rules, send, cmds };
}

const hotFan = {
  name: "Nóng bật quạt",
  conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 }],
  actions: [{ type: "command", deviceId: "living/fan", command: { on: true, level: 80 } }],
};

describe("rule validation", () => {
  test("a valid rule: enabled by default, commands cleaned like web commands", () => {
    const r = checkRule({
      ...hotFan,
      actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: true, level: 50, extra: 1 } }],
    });
    expect(r as unknown).toEqual({
      ok: true,
      rule: {
        name: "Nóng bật quạt",
        enabled: true,
        conditions: hotFan.conditions,
        actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: true, level: 50 } }],
      },
    });
  });

  test.each([
    [{ ...hotFan, name: "" }, "tên luật phải từ 1 đến 60 ký tự"],
    [{ ...hotFan, conditions: [] }, "cần từ 1 đến 5 điều kiện"],
    [{ ...hotFan, actions: [] }, "cần từ 1 đến 5 việc"],
    [{ ...hotFan, conditions: [{ type: "device", deviceId: "living/oven", field: "x", op: "==", value: 1 }] }, "điều kiện 1: không có thiết bị living/oven"],
    [{ ...hotFan, conditions: [{ type: "device", deviceId: "living/climate", field: "co2", op: ">", value: 1 }] }, "điều kiện 1: living/climate không có trường co2 (có: temp, humidity)"],
    [{ ...hotFan, conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: "30" }] }, "điều kiện 1: value của temp phải là number"],
    [{ ...hotFan, conditions: [{ type: "device", deviceId: "living/wall-button", field: "pressed", op: ">", value: true }] }, "điều kiện 1: pressed chỉ so sánh được bằng == hoặc !="],
    [{ ...hotFan, conditions: [{ type: "device", deviceId: "entrance/card-reader", field: "uid", op: "==", value: "A" }] }, "điều kiện 1: entrance/card-reader không dùng làm điều kiện được"],
    [{ ...hotFan, conditions: [{ type: "time", from: "22:00", to: "25:00" }] }, "điều kiện 1: from và to phải có dạng HH:MM, ví dụ 22:00"],
    [{ ...hotFan, conditions: [{ type: "mode", mode: "away" }] }, "cần ít nhất một điều kiện thiết bị hoặc giờ (chế độ dùng để lọc thêm)"],
    [{ ...hotFan, conditions: [...hotFan.conditions, { type: "mode", mode: "away", op: ">" }] }, "điều kiện 2: op của chế độ phải là == hoặc !="],
    [{ ...hotFan, actions: [{ type: "command", deviceId: "living/fan", command: { level: 120 } }] }, "việc 1: level phải là số nguyên từ 0 đến 100"],
    [{ ...hotFan, actions: [{ type: "command", deviceId: "living/fan", command: { on: false }, delaySeconds: -1 }] }, "việc 1: delaySeconds phải là số nguyên từ 0 đến 86400"],
    [{ ...hotFan, actions: [{ type: "mode", mode: "party" }] }, "việc 1: mode phải là home, sleep, guest hoặc away"],
    [{ ...hotFan, actions: [{ type: "notify", message: "Nóng", severity: "loud" }] }, "việc 1: severity phải là info, warning hoặc alarm"],
  ])("rejects %#", (body, error) => {
    expect(checkRule(body)).toEqual({ ok: false, error });
  });

  test("a window across midnight: 22:00 to 06:00", () => {
    const c = { type: "time" as const, from: "22:00", to: "06:00" };
    const at = (h: number, m = 0) => conditionHolds(c, { device: () => undefined, mode: "home", minuteOfDay: h * 60 + m });
    expect([at(21, 59), at(22), at(23, 30), at(0), at(5, 59), at(6)]).toEqual([false, true, true, true, true, false]);
  });

  test("a missing or failed reading (null) makes the condition false", () => {
    const c = { type: "device" as const, deviceId: "living/climate", field: "temp", op: "<" as const, value: 30 };
    expect(conditionHolds(c, { device: () => undefined, mode: "home", minuteOfDay: 0 })).toBe(false);
    expect(conditionHolds(c, { device: () => ({ temp: null }), mode: "home", minuteOfDay: 0 })).toBe(false);
    expect(conditionHolds(c, { device: () => ({ temp: 25 }), mode: "home", minuteOfDay: 0 })).toBe(true);
  });
});

describe("running rules", () => {
  test("above 30°C turns the fan on once per crossing, again after crossing back", async () => {
    const { rules, send, cmds, store, clock } = await setupRules();
    expect((await rules.add(hotFan)).ok).toBe(true);
    await send("living/climate", { temp: 29, humidity: 60 });
    await send("living/climate", { temp: 31, humidity: 60 });
    await send("living/climate", { temp: 32, humidity: 60 });
    expect(cmds("living/fan")).toEqual([{ on: true, level: 80 }]);
    expect(store.events.map((e) => e.message)).toContain('Luật "Nóng bật quạt" chạy');
    expect(store.events.map((e) => e.message)).toContain("Luật (Nóng bật quạt): Quạt phòng khách: bật, mức 80%");

    clock.advance(COOLDOWN_SECONDS * 1000);
    await send("living/climate", { temp: 28, humidity: 60 });
    await send("living/climate", { temp: 31, humidity: 60 });
    expect(cmds("living/fan")).toHaveLength(2);
  });

  test("a rule created while true does not run until next time", async () => {
    const { rules, send, cmds } = await setupRules();
    await send("living/climate", { temp: 33, humidity: 60 });
    await rules.add(hotFan);
    await send("living/climate", { temp: 34, humidity: 60 });
    expect(cmds("living/fan")).toEqual([]);
  });

  test("retained messages at connect do not run rules", async () => {
    const { rules, send, cmds } = await setupRules();
    await rules.add(hotFan);
    await send("living/climate", { temp: 33, humidity: 60 }, true);
    await send("living/climate", { temp: 34, humidity: 60 });
    expect(cmds("living/fan")).toEqual([]);
  });

  test("a disabled rule does not run", async () => {
    const { rules, send, cmds } = await setupRules();
    await rules.add({ ...hotFan, enabled: false });
    await send("living/climate", { temp: 31, humidity: 60 });
    expect(cmds("living/fan")).toEqual([]);
  });

  test("example from the plan: a touch turns the night light on", async () => {
    const { rules, send, cmds } = await setupRules();
    await rules.add({
      name: "Chạm nút thì đèn ngủ",
      conditions: [{ type: "device", deviceId: "living/wall-button", field: "pressed", op: "==", value: true }],
      actions: [{ type: "command", deviceId: "bedroom/night-light", command: { on: true, level: 100 } }],
    });
    await send("living/wall-button", { pressed: true });
    expect(cmds("bedroom/night-light")).toEqual([{ on: true, level: 100 }]);
  });

  test("example from the plan: after 22:00 a touch sets the light to 20%", async () => {
    const { rules, send, cmds, clock } = await setupRules();
    await rules.add({
      name: "Đêm chạm nút",
      conditions: [
        { type: "time", from: "22:00", to: "06:00" },
        { type: "device", deviceId: "living/wall-button", field: "pressed", op: "==", value: true },
      ],
      actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: true, level: 20 } }],
    });
    await send("living/wall-button", { pressed: true });
    await send("living/wall-button", { pressed: false });
    expect(cmds("living/ceiling-light")).toEqual([]);

    clock.set("2026-12-14T22:15:00Z");
    await send("living/wall-button", { pressed: true });
    expect(cmds("living/ceiling-light")).toEqual([{ on: true, level: 20 }]);
  });

  test("time conditions are re-checked by the clock without device changes", async () => {
    const { rules, cmds, clock } = await setupRules();
    await rules.add({
      name: "Mở cửa lúc 10:01",
      conditions: [{ type: "time", from: "10:01", to: "10:02" }],
      actions: [{ type: "command", deviceId: "entrance/door", command: { position: "open" } }],
    });
    clock.advance(TIME_CHECK_SECONDS * 1000);
    await flush();
    expect(cmds("entrance/door")).toEqual([]);
    clock.advance(TIME_CHECK_SECONDS * 1000);
    await flush();
    expect(cmds("entrance/door")).toEqual([{ position: "open" }]);
    clock.advance(TIME_CHECK_SECONDS * 1000);
    await flush();
    expect(cmds("entrance/door")).toHaveLength(1);
  });

  test("a one-minute window runs once a day, again the next day", async () => {
    const { rules, cmds, clock } = await setupRules();
    await rules.add({
      name: "Hẹn giờ 10:01: tắt đèn trần",
      conditions: [{ type: "time", from: "10:01", to: "10:02" }],
      actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: false } }],
    });
    const oneDay = (24 * 3600) / TIME_CHECK_SECONDS + 6;
    for (let i = 0; i < oneDay; i++) {
      clock.advance(TIME_CHECK_SECONDS * 1000);
      await flush();
    }
    expect(cmds("living/ceiling-light")).toEqual([{ on: false }, { on: false }]);
  });

  test("mode condition: runs only when away; the notify action is logged", async () => {
    const { rules, send, modes, store } = await setupRules();
    await rules.add({
      name: "Vắng nhà mà nóng",
      conditions: [
        { type: "mode", mode: "away" },
        { type: "device", deviceId: "living/climate", field: "temp", op: ">=", value: 35 },
      ],
      actions: [{ type: "notify", message: "Nhà đang rất nóng", severity: "warning" }],
    });
    await send("living/climate", { temp: 36, humidity: 50 });
    expect(store.events.some((e) => e.message === "Nhà đang rất nóng")).toBe(false);
    await modes.setMode("away", "web");
    await flush();
    const notice = store.events.find((e) => e.message === "Nhà đang rất nóng");
    expect(notice).toMatchObject({ kind: "rule-notify", severity: "warning" });
  });

  test("mode exclusion: dark turns the light on unless away or sleeping", async () => {
    const { rules, send, modes, cmds, clock } = await setupRules();
    await rules.add({
      name: "Tối thì bật đèn ngủ",
      conditions: [
        { type: "device", deviceId: "living/light-sensor", field: "dark", op: "==", value: true },
        { type: "mode", mode: "away", op: "!=" },
        { type: "mode", mode: "sleep", op: "!=" },
      ],
      actions: [{ type: "command", deviceId: "bedroom/night-light", command: { on: true } }],
    });
    await modes.setMode("away", "web");
    await flush();
    const byRule = () => cmds("bedroom/night-light").filter((c) => JSON.stringify(c) === '{"on":true}').length;
    await send("living/light-sensor", { dark: true });
    expect(byRule()).toBe(0);

    await modes.setMode("home", "web");
    await flush();
    expect(byRule()).toBe(1);

    clock.advance(COOLDOWN_SECONDS * 1000 + 1);
    await modes.setMode("guest", "web");
    await flush();
    expect(byRule()).toBe(1);
  });

  test("mode action: rain switches to sleep mode (trial example)", async () => {
    const { rules, send, modes } = await setupRules();
    await rules.add({
      name: "Mưa thì đi ngủ",
      conditions: [{ type: "device", deviceId: "balcony/rain", field: "raining", op: "==", value: true }],
      actions: [{ type: "mode", mode: "sleep" }],
    });
    await send("balcony/rain", { raining: true });
    expect(modes.current()).toBe("sleep");
  });

  test("delayed command: on now, off after 60 seconds; editing cancels it", async () => {
    const { rules, send, cmds, clock } = await setupRules();
    const added = await rules.add({
      name: "Cửa mở thì bật đèn một phút",
      conditions: [{ type: "device", deviceId: "entrance/door", field: "position", op: "==", value: "open" }],
      actions: [
        { type: "command", deviceId: "living/ceiling-light", command: { on: true, level: 100 } },
        { type: "command", deviceId: "living/ceiling-light", command: { on: false }, delaySeconds: 60 },
      ],
    });
    await send("entrance/door", { position: "open" });
    expect(cmds("living/ceiling-light")).toEqual([{ on: true, level: 100 }]);
    clock.advance(60_000);
    await flush();
    expect(cmds("living/ceiling-light")).toEqual([{ on: true, level: 100 }, { on: false }]);

    await send("entrance/door", { position: "closed" });
    clock.advance(COOLDOWN_SECONDS * 1000);
    await send("entrance/door", { position: "open" });
    expect(cmds("living/ceiling-light")).toHaveLength(3);
    if (!added.ok) throw new Error("luật phải hợp lệ");
    await rules.update(added.rule.id, { ...added.rule, enabled: false });
    clock.advance(60_000);
    await flush();
    expect(cmds("living/ceiling-light")).toHaveLength(3);
  });

  test("a rule runs at most once every 2 seconds", async () => {
    const { rules, send, cmds, clock } = await setupRules();
    await rules.add(hotFan);
    for (const temp of [31, 29, 31]) await send("living/climate", { temp, humidity: 60 });
    expect(cmds("living/fan")).toHaveLength(1);
    clock.advance(COOLDOWN_SECONDS * 1000);
    for (const temp of [29, 31]) await send("living/climate", { temp, humidity: 60 });
    expect(cmds("living/fan")).toHaveLength(2);
  });

  test("broker lost: logs a warning instead of staying silent", async () => {
    const { rules, send, broker, store } = await setupRules();
    await rules.add(hotFan);
    broker.isConnected = false;
    await send("living/climate", { temp: 31, humidity: 60 });
    expect(store.events.find((e) => e.message.startsWith('Luật "Nóng bật quạt" không gửi được lệnh'))).toMatchObject({
      severity: "warning",
    });
  });

  test("rules saved earlier are loaded at startup", async () => {
    const ctx = await setupRules();
    await ctx.rules.add(hotFan);
    const again = new UserRules({ ...ctx, timers: ctx.clock, setMode: async () => {}, minuteOfDay: utcMinute });
    await again.load();
    expect(again.list().map((r) => r.name)).toEqual(["Nóng bật quạt"]);
  });
});

describe("saving a rule without changes", () => {
  test("keeps the rule as it is, including a delayed command", async () => {
    const { rules, send, cmds, clock } = await setupRules();
    const added = await rules.add({
      name: "Cửa mở thì bật đèn một phút",
      conditions: [{ type: "device", deviceId: "entrance/door", field: "position", op: "==", value: "open" }],
      actions: [{ type: "command", deviceId: "living/ceiling-light", command: { on: false }, delaySeconds: 60 }],
    });
    if (!added.ok) throw new Error("luật phải hợp lệ");
    await send("entrance/door", { position: "open" });
    const saved = await rules.update(added.rule.id, structuredClone(added.rule));
    expect(saved.ok && saved.rule).toBe(added.rule);
    clock.advance(60_000);
    await flush();
    expect(cmds("living/ceiling-light")).toEqual([{ on: false }]);
  });
});
