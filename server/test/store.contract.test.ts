// Contract test của port Store: cùng một bộ test chạy cho bản giả (MemoryStore) và PostgreSQL.
// PostgreSQL chỉ chạy khi có TEST_DATABASE_URL, và tên database phải kết thúc bằng _test vì test xóa sạch dữ liệu.
//   TEST_DATABASE_URL=postgres://postgres@localhost:5432/domisen_test bun test

import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { MemoryStore } from "../src/adapters/memory.ts";
import { PostgresStore } from "../src/adapters/postgres.ts";
import type { Store } from "../src/core/ports.ts";

const TEST_URL = process.env.TEST_DATABASE_URL;

/** Kết nối tới database test, xóa sạch rồi chạy migration. */
export async function freshPostgres(): Promise<PostgresStore> {
  if (!TEST_URL) throw new Error("thiếu TEST_DATABASE_URL");
  const name = new URL(TEST_URL).pathname.slice(1);
  if (!name.endsWith("_test")) throw new Error(`TEST_DATABASE_URL phải trỏ tới database tên kết thúc bằng _test, đang là "${name}"`);
  const store = await PostgresStore.connect(TEST_URL);
  await store.sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await store.migrate();
  return store;
}

const factories: [string, () => Promise<Store>][] = [["MemoryStore", async () => new MemoryStore()]];
if (TEST_URL) factories.push(["PostgresStore", freshPostgres]);

const opened: PostgresStore[] = [];
afterAll(async () => {
  for (const s of opened) await s.close();
});

describe.each(factories)("Store: %s", (_name, make) => {
  let store: Store;
  beforeEach(async () => {
    store = await make();
    if (store instanceof PostgresStore) opened.push(store);
  });

  test("addEvent trả về id tăng dần và đủ trường", async () => {
    const at = new Date("2026-12-14T10:00:00Z");
    const a = await store.addEvent({ at, kind: "gas", severity: "alarm", deviceId: "kitchen/gas", message: "Có gas", data: { alarm: true } });
    const b = await store.addEvent({ at, kind: "node", severity: "info", message: "Board guard đã kết nối" });
    expect(b.id).toBeGreaterThan(a.id);
    expect(a).toMatchObject({ at: "2026-12-14T10:00:00.000Z", kind: "gas", severity: "alarm", deviceId: "kitchen/gas", message: "Có gas", data: { alarm: true } });
    expect(b).toMatchObject({ deviceId: null, data: null });
  });

  test("listEvents: mới nhất trước, giới hạn và phân trang theo id", async () => {
    const at = new Date("2026-12-14T10:00:00Z");
    for (let i = 1; i <= 5; i++) await store.addEvent({ at, kind: "command", severity: "info", message: `lệnh ${i}` });
    const page1 = await store.listEvents({ limit: 2 });
    expect(page1.map((e) => e.message)).toEqual(["lệnh 5", "lệnh 4"]);
    const page2 = await store.listEvents({ limit: 2, beforeId: page1[1]!.id });
    expect(page2.map((e) => e.message)).toEqual(["lệnh 3", "lệnh 2"]);
  });

  test("climateHistory: trung bình theo khoảng, bỏ giá trị null, cũ trước, trong khoảng thời gian", async () => {
    const t = (s: string) => new Date(`2026-12-14T10:${s}Z`);
    await store.saveReading("living/climate", { temp: 27, humidity: 60 }, t("00:05"));
    await store.saveReading("living/climate", { temp: 28, humidity: 62 }, t("00:35"));
    await store.saveReading("living/climate", { temp: null, humidity: null }, t("00:50"));
    await store.saveReading("living/climate", { temp: 30, humidity: 70 }, t("01:10"));
    await store.saveReading("living/fan", { on: true, level: 50 }, t("00:20"));
    await store.saveReading("living/climate", { temp: 40, humidity: 90 }, t("09:00")); // ngoài khoảng

    const points = await store.climateHistory({ from: t("00:00"), to: t("05:00"), bucketSeconds: 60 });
    expect(points).toEqual([
      { at: "2026-12-14T10:00:00.000Z", temp: 27.5, humidity: 61 },
      { at: "2026-12-14T10:01:00.000Z", temp: 30, humidity: 70 },
    ]);
  });

  test("readingHistory: một trường của một thiết bị, trung bình theo khoảng, bỏ lần không có số, cũ trước", async () => {
    const t = (s: string) => new Date(`2026-12-14T10:${s}Z`);
    await store.saveReading("kitchen/gas", { ppm_raw: 800, alarm: false }, t("00:05"));
    await store.saveReading("kitchen/gas", { ppm_raw: 900, alarm: false }, t("00:35"));
    await store.saveReading("kitchen/gas", { ppm_raw: null, alarm: false }, t("00:50"));
    await store.saveReading("kitchen/gas", { ppm_raw: 1300, alarm: true }, t("01:10"));
    await store.saveReading("living/light-sensor", { light_raw: 2000, dark: false }, t("00:20"));
    await store.saveReading("kitchen/gas", { ppm_raw: 5000, alarm: true }, t("09:00")); // ngoài khoảng

    const points = await store.readingHistory({ deviceId: "kitchen/gas", field: "ppm_raw", from: t("00:00"), to: t("05:00"), bucketSeconds: 60 });
    expect(points).toEqual([
      { at: "2026-12-14T10:00:00.000Z", value: 850 },
      { at: "2026-12-14T10:01:00.000Z", value: 1300 },
    ]);
    const light = await store.readingHistory({ deviceId: "living/light-sensor", field: "light_raw", from: t("00:00"), to: t("05:00"), bucketSeconds: 60 });
    expect(light).toEqual([{ at: "2026-12-14T10:00:00.000Z", value: 2000 }]);
  });

  test("setting: chưa có thì undefined, ghi đè được, giữ kiểu JSON", async () => {
    expect(await store.getSetting("thresholds")).toBeUndefined();
    await store.setSetting("thresholds", { fanOn: 30 });
    await store.setSetting("thresholds", { fanOn: 29.5, fanOff: 28 });
    expect(await store.getSetting<Record<string, number>>("thresholds")).toEqual({ fanOn: 29.5, fanOff: 28 });
    await store.setSetting("mode", "sleep");
    expect(await store.getSetting<string>("mode")).toBe("sleep");
  });

  test("đăng ký thông báo đẩy: thêm, đổi khóa khi trùng endpoint, liệt kê, xóa", async () => {
    const a = { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys: { p256dh: "P-a", auth: "A-a" } };
    const b = { endpoint: "https://fcm.googleapis.com/fcm/send/b", keys: { p256dh: "P-b", auth: "A-b" } };
    expect(await store.listPushSubscriptions()).toEqual([]);
    await store.savePushSubscription(a);
    await store.savePushSubscription(b);
    expect(await store.listPushSubscriptions()).toEqual([a, b]);
    const a2 = { ...a, keys: { p256dh: "P-a2", auth: "A-a2" } };
    await store.savePushSubscription(a2);
    expect(await store.listPushSubscriptions()).toEqual([a2, b]);
    expect(await store.removePushSubscription(a.endpoint)).toBe(true);
    expect(await store.removePushSubscription(a.endpoint)).toBe(false);
    expect(await store.listPushSubscriptions()).toEqual([b]);
  });

  test("thẻ: thêm, tìm, đổi tên, liệt kê cũ trước, xóa", async () => {
    expect(await store.findCard("A3F2197C")).toBeUndefined();
    const a = await store.saveCard("A3F2197C", "Thẻ của Hoàng");
    await Bun.sleep(5);
    await store.saveCard("04B2C3D4", "Thẻ của Biên");
    expect(a).toMatchObject({ uid: "A3F2197C", name: "Thẻ của Hoàng" });
    const renamed = await store.saveCard("A3F2197C", "Hoàng");
    expect(renamed.createdAt).toBe(a.createdAt);
    expect((await store.listCards()).map((c) => [c.uid, c.name])).toEqual([["A3F2197C", "Hoàng"], ["04B2C3D4", "Thẻ của Biên"]]);
    expect(await store.removeCard("A3F2197C")).toBe(true);
    expect(await store.removeCard("A3F2197C")).toBe(false);
    expect((await store.listCards()).map((c) => c.uid)).toEqual(["04B2C3D4"]);
  });

  test("luật: thêm, liệt kê, sửa, xóa; điều kiện và việc giữ nguyên dạng JSON", async () => {
    const input = {
      name: "Nóng bật quạt",
      enabled: true,
      conditions: [{ type: "device" as const, deviceId: "living/climate", field: "temp", op: ">" as const, value: 30 }],
      actions: [{ type: "command" as const, deviceId: "living/fan", command: { on: true, level: 80 } }],
    };
    const a = await store.addRule(input);
    // Không dùng expect.any trong toMatchObject: Bun gán matcher vào chính đối tượng được so.
    expect(typeof a.id).toBe("number");
    expect(a).toMatchObject(input);
    const b = await store.addRule({ ...input, name: "Thứ hai", enabled: false });
    expect((await store.listRules()).map((r) => r.name)).toEqual(["Nóng bật quạt", "Thứ hai"]);
    const changed = await store.updateRule(a.id, { ...input, name: "Đổi tên" });
    expect(changed).toMatchObject({ id: a.id, name: "Đổi tên", createdAt: a.createdAt });
    expect(await store.updateRule(9999, input)).toBeUndefined();
    expect(await store.removeRule(b.id)).toBe(true);
    expect(await store.removeRule(b.id)).toBe(false);
    const [left, ...rest] = await store.listRules();
    expect(rest).toEqual([]);
    expect(left).toMatchObject({ id: a.id, conditions: input.conditions, actions: input.actions });
  });
});

test.skipIf(!TEST_URL)("a renamed migration file is not applied again", async () => {
  const store = await freshPostgres();
  opened.push(store);
  await store.sql`UPDATE schema_migrations SET name = split_part(name, '_', 1) || '_previous_name.sql'`;
  expect(await store.migrate()).toEqual([]);
});
