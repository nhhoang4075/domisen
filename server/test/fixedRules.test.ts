import { describe, expect, test } from "bun:test";
import { DEFAULT_RULE_SETTINGS, loadRuleSettings, mergeRuleSettings } from "../src/core/ruleSettings.ts";
import { FixedRules, RULE_SETTINGS_KEY } from "../src/services/fixedRules.ts";
import { flush, setup } from "./helpers.ts";

async function setupRules(allowed?: (rule: string) => boolean) {
  const ctx = setup();
  const rules = new FixedRules({ ...ctx, allowed });
  await rules.load();
  ctx.domisen.use(rules);
  const send = async (topic: string, state: object, retained = false) => {
    ctx.broker.receive(`domisen/${topic}/state`, state, retained);
    await flush();
  };
  const light = () => ctx.broker.sentTo("domisen/living/ceiling-light/cmd");
  const fan = () => ctx.broker.sentTo("domisen/living/fan/cmd");
  return { ...ctx, rules, send, light, fan };
}

describe("defaults", () => {
  test("match the documentation", () => {
    expect(DEFAULT_RULE_SETTINGS).toEqual({
      autoLight: { enabled: true, level: 80 },
      autoFan: { enabled: true, onAtOrAbove: 30, offBelow: 29, level: 100 },
      autoClothesline: { enabled: true },
    });
  });
});

describe("on in the dark, off in the light", () => {
  test("dark: turns the light on at level 80", async () => {
    const { send, light, store } = await setupRules();
    await send("living/ceiling-light", { on: false, level: 100 });
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    expect(light()).toEqual([]);
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([{ on: true, level: 80 }]);
    expect(store.events.at(-1)?.message).toBe("Luật (trời tối): Đèn trần: bật, mức 80%");
  });

  test("does not resend if the light is already on", async () => {
    const { send, light } = await setupRules();
    await send("living/ceiling-light", { on: true, level: 50 });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([]);
  });

  test("turns off the light it turned on when bright again", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/ceiling-light", { on: true, level: 80 });
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    expect(light()).toEqual([{ on: true, level: 80 }, { on: false }]);
  });

  test("leaves a manually controlled light alone", async () => {
    const { send, light, domisen } = await setupRules();
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/ceiling-light", { on: true, level: 80 });
    await domisen.sendCommand("living/ceiling-light", { level: 30 }, "web");
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    expect(light()).toEqual([{ on: true, level: 80 }, { level: 30 }]);
  });

  test("leaves a manually switched-on light alone", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    await send("living/ceiling-light", { on: true, level: 100 });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    expect(light()).toEqual([]);
  });

  test("retained messages at startup do not turn the light on", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 500, dark: true }, true);
    expect(light()).toEqual([]);
  });
});

describe("fan when hot", () => {
  test("fan on at 100 from 30 degrees, off below 29", async () => {
    const { send, fan } = await setupRules();
    await send("living/fan", { on: false, level: 100 });
    await send("living/climate", { temp: 29.9, humidity: 60 });
    expect(fan()).toEqual([]);
    await send("living/climate", { temp: 30, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }]);
    await send("living/fan", { on: true, level: 100 });
    await send("living/climate", { temp: 29.2, humidity: 60 });
    expect(fan()).toHaveLength(1);
    await send("living/climate", { temp: 28.9, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }, { on: false }]);
  });

  test("leaves a manually switched-on fan alone", async () => {
    const { send, fan, domisen } = await setupRules();
    await domisen.sendCommand("living/fan", { on: true, level: 40 }, "web");
    await send("living/fan", { on: true, level: 40 });
    await send("living/climate", { temp: 25, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 40 }]);
  });

  test("stops managing the fan after the user changes its level", async () => {
    const { send, fan, domisen } = await setupRules();
    await send("living/climate", { temp: 31, humidity: 60 });
    await send("living/fan", { on: true, level: 100 });
    await domisen.sendCommand("living/fan", { level: 50 }, "web");
    await send("living/climate", { temp: 25, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }, { level: 50 }]);
  });

  test("does nothing when the sensor fails (temp null)", async () => {
    const { send, fan } = await setupRules();
    await send("living/climate", { temp: null, humidity: null });
    expect(fan()).toEqual([]);
  });

  test("thresholds can be changed and are saved", async () => {
    const { send, fan, rules, store } = await setupRules();
    const r = await rules.updateSettings({ autoFan: { onAtOrAbove: 27, offBelow: 26.5 } });
    expect(r.ok).toBe(true);
    expect(store.settings.get(RULE_SETTINGS_KEY)).toMatchObject({ autoFan: { onAtOrAbove: 27, offBelow: 26.5, level: 100 } });
    await send("living/climate", { temp: 27.1, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }]);
  });
});

describe("clothesline", () => {
  test("pulls the clothesline in on rain, sends nothing if already in", async () => {
    const { send, broker } = await setupRules();
    await send("balcony/clothesline", { position: "out" });
    await send("balcony/rain", { raining: true });
    expect(broker.sentTo("domisen/balcony/clothesline/cmd")).toEqual([{ position: "in" }]);
    await send("balcony/clothesline", { position: "in" });
    await send("balcony/rain", { raining: false });
    await send("balcony/rain", { raining: true });
    expect(broker.sentTo("domisen/balcony/clothesline/cmd")).toHaveLength(1);
  });
});

describe("switching rules", () => {
  test("a disabled rule does not run", async () => {
    const { send, fan, broker, rules } = await setupRules();
    await rules.updateSettings({ autoFan: { enabled: false }, autoClothesline: { enabled: false } });
    await send("living/climate", { temp: 35, humidity: 60 });
    await send("balcony/rain", { raining: true });
    expect(fan()).toEqual([]);
    expect(broker.published).toEqual([]);
  });

  test("a mode can pause individual rules", async () => {
    const { send, light } = await setupRules((rule) => rule !== "autoLight");
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([]);
  });
});

describe("settings validation", () => {
  const base = DEFAULT_RULE_SETTINGS;
  test("accepts a partial patch", () => {
    const r = mergeRuleSettings(base, { autoLight: { level: 50 } });
    expect(r.ok && r.settings.autoLight).toEqual({ enabled: true, level: 50 });
  });
  test("rejects unknown keys, wrong types and off thresholds not below on", () => {
    expect(mergeRuleSettings(base, { autoDoor: {} })).toEqual({ ok: false, error: "không có luật autoDoor" });
    expect(mergeRuleSettings(base, { autoFan: { speed: 1 } })).toEqual({ ok: false, error: "autoFan không có trường speed" });
    expect(mergeRuleSettings(base, { autoFan: { onAtOrAbove: "30" } })).toEqual({ ok: false, error: "autoFan.onAtOrAbove sai kiểu" });
    expect(mergeRuleSettings(base, { autoFan: { offBelow: 30 } }).ok).toBe(false);
    expect(mergeRuleSettings(base, { autoLight: { level: 0 } }).ok).toBe(false);
  });
  test("missing saved fields fall back to defaults", () => {
    expect(loadRuleSettings({ autoFan: { onAtOrAbove: 28, offBelow: 27 } }).autoFan).toEqual({ enabled: true, onAtOrAbove: 28, offBelow: 27, level: 100 });
    expect(loadRuleSettings("rác")).toEqual(base);
    const old = loadRuleSettings({ autoCurtain: { enabled: false }, autoClothesline: { enabled: false }, autoFan: { enabled: false } });
    expect(old).toEqual({ ...base, autoFan: { ...base.autoFan, enabled: false }, autoClothesline: { enabled: false } });
    expect(Object.keys(old).sort()).toEqual(["autoClothesline", "autoFan", "autoLight"]);
  });
});
