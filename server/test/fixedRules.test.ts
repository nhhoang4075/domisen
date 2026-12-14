// Luật tự động cố định. Giá trị mặc định lấy từ docs/server.md, mục "Luật tự động cố định".
import { describe, expect, test } from "bun:test";
import { DEFAULT_RULE_SETTINGS, loadRuleSettings, mergeRuleSettings } from "../src/core/ruleSettings.ts";
import { FixedRules, RULE_SETTINGS_KEY } from "../src/services/fixedRules.ts";
import { flush, setup } from "./helpers.ts";

const MIN = 60_000;

async function setupRules(allowed?: (rule: string) => boolean) {
  const ctx = setup();
  const rules = new FixedRules({ ...ctx, timers: ctx.clock, allowed });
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

describe("mặc định", () => {
  test("đúng như tài liệu", () => {
    expect(DEFAULT_RULE_SETTINGS).toEqual({
      autoLight: { enabled: true, level: 80, offAfterMinutes: 3 },
      autoFan: { enabled: true, onAtOrAbove: 30, offBelow: 29, level: 100 },
      autoCurtain: { enabled: true },
      autoClothesline: { enabled: true },
    });
  });
});

describe("trời tối và có người thì bật đèn trần", () => {
  test("tối rồi có chuyển động: bật đèn mức 80", async () => {
    const { send, light, store } = await setupRules();
    await send("living/ceiling-light", { on: false, level: 100 });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([]);
    await send("living/motion", { motion: true });
    expect(light()).toEqual([{ on: true, level: 80 }]);
    expect(store.events.at(-1)?.message).toBe("Luật (trời tối và có người): Đèn trần: bật, mức 80%");
  });

  test("có người rồi mới tối (che quang trở): bật đèn", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    await send("living/motion", { motion: true });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([{ on: true, level: 80 }]);
  });

  test("mới hết chuyển động chưa quá 3 phút vẫn tính là có người", async () => {
    const { send, light, clock } = await setupRules();
    await send("living/motion", { motion: true });
    await send("living/motion", { motion: false });
    clock.advance(2 * MIN);
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([{ on: true, level: 80 }]);
  });

  test("hết người quá 3 phút thì không bật", async () => {
    const { send, light, clock } = await setupRules();
    await send("living/motion", { motion: true });
    await send("living/motion", { motion: false });
    clock.advance(3 * MIN);
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([]);
  });

  test("trời sáng thì không bật; đèn đang bật thì không gửi lại", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 1900, dark: false });
    await send("living/motion", { motion: true });
    expect(light()).toEqual([]);
    await send("living/ceiling-light", { on: true, level: 50 });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    expect(light()).toEqual([]);
  });

  test("hết chuyển động 3 phút thì tự tắt đèn luật đã bật", async () => {
    const { send, light, clock } = await setupRules();
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/motion", { motion: true });
    await send("living/ceiling-light", { on: true, level: 80 });
    await send("living/motion", { motion: false });
    clock.advance(3 * MIN - 1);
    expect(light()).toEqual([{ on: true, level: 80 }]);
    clock.advance(1);
    await flush();
    expect(light()).toEqual([{ on: true, level: 80 }, { on: false }]);
  });

  test("có chuyển động lại trước 3 phút thì không tắt", async () => {
    const { send, light, clock } = await setupRules();
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/motion", { motion: true });
    await send("living/ceiling-light", { on: true, level: 80 });
    await send("living/motion", { motion: false });
    clock.advance(2 * MIN);
    await send("living/motion", { motion: true });
    clock.advance(10 * MIN);
    await flush();
    expect(light()).toEqual([{ on: true, level: 80 }]);
  });

  test("người dùng tự điều khiển đèn thì luật không tự tắt nữa", async () => {
    const { send, light, clock, domisen } = await setupRules();
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/motion", { motion: true });
    await send("living/ceiling-light", { on: true, level: 80 });
    await domisen.sendCommand("living/ceiling-light", { level: 30 }, "web");
    await send("living/motion", { motion: false });
    clock.advance(30 * MIN);
    await flush();
    expect(light()).toEqual([{ on: true, level: 80 }, { level: 30 }]);
  });

  test("đèn người dùng tự bật thì luật không tắt", async () => {
    const { send, light, clock } = await setupRules();
    await send("living/ceiling-light", { on: true, level: 100 });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/motion", { motion: true });
    await send("living/motion", { motion: false });
    clock.advance(30 * MIN);
    await flush();
    expect(light()).toEqual([]);
  });

  test("tin retain lúc server mới nối không làm bật đèn", async () => {
    const { send, light } = await setupRules();
    await send("living/light-sensor", { light_raw: 500, dark: true }, true);
    await send("living/motion", { motion: true }, true);
    expect(light()).toEqual([]);
  });
});

describe("nóng thì bật quạt", () => {
  test("từ 30 độ bật quạt mức 100, dưới 29 độ tắt", async () => {
    const { send, fan } = await setupRules();
    await send("living/fan", { on: false, level: 100 });
    await send("living/climate", { temp: 29.9, humidity: 60 });
    expect(fan()).toEqual([]);
    await send("living/climate", { temp: 30, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }]);
    await send("living/fan", { on: true, level: 100 });
    await send("living/climate", { temp: 29.2, humidity: 60 }); // giữa hai ngưỡng: giữ nguyên
    expect(fan()).toHaveLength(1);
    await send("living/climate", { temp: 28.9, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }, { on: false }]);
  });

  test("quạt người dùng tự bật thì mát cũng không tắt", async () => {
    const { send, fan, domisen } = await setupRules();
    await domisen.sendCommand("living/fan", { on: true, level: 40 }, "web");
    await send("living/fan", { on: true, level: 40 });
    await send("living/climate", { temp: 25, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 40 }]);
  });

  test("người dùng đổi mức quạt sau khi luật bật thì luật không tắt nữa", async () => {
    const { send, fan, domisen } = await setupRules();
    await send("living/climate", { temp: 31, humidity: 60 });
    await send("living/fan", { on: true, level: 100 });
    await domisen.sendCommand("living/fan", { level: 50 }, "web");
    await send("living/climate", { temp: 25, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }, { level: 50 }]);
  });

  test("cảm biến lỗi (temp null) thì không làm gì", async () => {
    const { send, fan } = await setupRules();
    await send("living/climate", { temp: null, humidity: null });
    expect(fan()).toEqual([]);
  });

  test("ngưỡng đổi được và được lưu", async () => {
    const { send, fan, rules, store } = await setupRules();
    const r = await rules.updateSettings({ autoFan: { onAtOrAbove: 27, offBelow: 26.5 } });
    expect(r.ok).toBe(true);
    expect(store.settings.get(RULE_SETTINGS_KEY)).toMatchObject({ autoFan: { onAtOrAbove: 27, offBelow: 26.5, level: 100 } });
    await send("living/climate", { temp: 27.1, humidity: 60 });
    expect(fan()).toEqual([{ on: true, level: 100 }]);
  });
});

describe("rèm và giàn phơi", () => {
  test("trời tối thì đóng rèm (một lần, lúc vừa tối)", async () => {
    const { send, broker } = await setupRules();
    await send("living/curtain", { position: "open" });
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/light-sensor", { light_raw: 450, dark: true });
    expect(broker.sentTo("domisen/living/curtain/cmd")).toEqual([{ position: "closed" }]);
  });

  test("trời mưa thì thu giàn phơi vào; đã ở trong thì không gửi", async () => {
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

describe("bật tắt luật", () => {
  test("tắt luật thì không chạy", async () => {
    const { send, fan, broker, rules } = await setupRules();
    await rules.updateSettings({ autoFan: { enabled: false }, autoClothesline: { enabled: false } });
    await send("living/climate", { temp: 35, humidity: 60 });
    await send("balcony/rain", { raining: true });
    expect(fan()).toEqual([]);
    expect(broker.published).toEqual([]);
  });

  test("chế độ tạm dừng được từng luật", async () => {
    const { send, light } = await setupRules((rule) => rule !== "autoLight");
    await send("living/light-sensor", { light_raw: 500, dark: true });
    await send("living/motion", { motion: true });
    expect(light()).toEqual([]);
  });
});

describe("kiểm tra cài đặt", () => {
  const base = DEFAULT_RULE_SETTINGS;
  test("nhận một phần cài đặt", () => {
    const r = mergeRuleSettings(base, { autoLight: { level: 50 } });
    expect(r.ok && r.settings.autoLight).toEqual({ enabled: true, level: 50, offAfterMinutes: 3 });
  });
  test("từ chối khóa lạ, sai kiểu, ngưỡng tắt không nhỏ hơn ngưỡng bật", () => {
    expect(mergeRuleSettings(base, { autoDoor: {} })).toEqual({ ok: false, error: "không có luật autoDoor" });
    expect(mergeRuleSettings(base, { autoFan: { speed: 1 } })).toEqual({ ok: false, error: "autoFan không có trường speed" });
    expect(mergeRuleSettings(base, { autoFan: { onAtOrAbove: "30" } })).toEqual({ ok: false, error: "autoFan.onAtOrAbove sai kiểu" });
    expect(mergeRuleSettings(base, { autoFan: { offBelow: 30 } }).ok).toBe(false);
    expect(mergeRuleSettings(base, { autoLight: { level: 0 } }).ok).toBe(false);
  });
  test("cài đặt đã lưu thiếu trường thì lấy mặc định cho trường thiếu", () => {
    expect(loadRuleSettings({ autoFan: { onAtOrAbove: 28, offBelow: 27 } }).autoFan).toEqual({ enabled: true, onAtOrAbove: 28, offBelow: 27, level: 100 });
    expect(loadRuleSettings("rác")).toEqual(base);
  });
});
