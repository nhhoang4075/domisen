// Port: những gì lõi server cần từ thế giới bên ngoài. Lõi (core, services) chỉ biết các interface này,
// không biết MQTT.js, Bun.SQL hay Bun.serve. Bản thật nằm ở src/adapters, bản giả cho test ở src/adapters/memory.ts.

import type { Card, ClimatePoint, HouseEvent, NewEvent, PushSubscription, ReadingPoint } from "./types.ts";
import type { RuleInput, UserRule } from "./userRules.ts";

/** Gửi và nhận tin MQTT. */
export interface Broker {
  /** Đang nối broker hay không. Mất kết nối thì server từ chối lệnh thay vì để lệnh xếp hàng. */
  connected(): boolean;
  publish(topic: string, payload: string, options: { retain: boolean }): void;
  /** `retained`: tin cũ broker giữ lại, nhận được ngay lúc đăng ký. */
  onMessage(handler: (topic: string, payload: string, retained: boolean) => void): void;
  /** Báo mỗi lần nối được hoặc mất kết nối broker, để web hiện cảnh báo. */
  onConnectionChange(handler: (connected: boolean) => void): void;
}

/** Nơi lưu số đo, nhật ký và cài đặt (PostgreSQL). */
export interface Store {
  saveReading(deviceId: string, state: unknown, at: Date): Promise<void>;
  addEvent(event: NewEvent): Promise<HouseEvent>;
  /** Sự kiện mới nhất trước, tối đa `limit` dòng, chỉ lấy dòng có id nhỏ hơn `beforeId` nếu có. */
  listEvents(options: { limit: number; beforeId?: number }): Promise<HouseEvent[]>;
  /** Nhiệt độ, độ ẩm trung bình theo từng khoảng `bucketSeconds`, cũ trước. */
  climateHistory(options: { from: Date; to: Date; bucketSeconds: number }): Promise<ClimatePoint[]>;
  /** Một số đo (`field` của `deviceId`) trung bình theo từng khoảng `bucketSeconds`, cũ trước. Khoảng không có số đo thì bỏ. */
  readingHistory(options: { deviceId: string; field: string; from: Date; to: Date; bucketSeconds: number }): Promise<ReadingPoint[]>;
  getSetting<T>(key: string): Promise<T | undefined>;
  setSetting(key: string, value: unknown): Promise<void>;

  /** Thẻ từ được phép, cũ trước. */
  listCards(): Promise<Card[]>;
  findCard(uid: string): Promise<Card | undefined>;
  /** Thêm hoặc đổi tên thẻ. */
  saveCard(uid: string, name: string): Promise<Card>;
  /** Trả true nếu có thẻ để xóa. */
  removeCard(uid: string): Promise<boolean>;

  /** Thiết bị đã bật thông báo đẩy, cũ trước. */
  listPushSubscriptions(): Promise<PushSubscription[]>;
  /** Thêm, hoặc đổi khóa nếu `endpoint` đã có. */
  savePushSubscription(subscription: PushSubscription): Promise<void>;
  /** Trả true nếu có để xóa. */
  removePushSubscription(endpoint: string): Promise<boolean>;

  /** Luật người dùng tạo, cũ trước. */
  listRules(): Promise<UserRule[]>;
  addRule(rule: RuleInput): Promise<UserRule>;
  /** Trả undefined nếu không có luật đó. */
  updateRule(id: number, rule: RuleInput): Promise<UserRule | undefined>;
  removeRule(id: number): Promise<boolean>;
}

/** Gửi một thông báo đẩy tới một thiết bị (Web Push). */
export interface PushSender {
  /** `gone: true` nghĩa là thiết bị đã hủy đăng ký (dịch vụ push trả 404 hoặc 410), nên xóa khỏi danh sách. */
  send(subscription: PushSubscription, payload: string): Promise<{ ok: true } | { ok: false; gone: boolean; error: string }>;
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** Hẹn giờ chạy một việc sau một khoảng. Trả về hàm hủy. */
export interface Timers {
  after(ms: number, fn: () => void): () => void;
}

export const systemTimers: Timers = {
  after(ms, fn) {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
};

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}

export const consoleLogger: Logger = {
  info: (m) => console.log(m),
  warn: (m) => console.warn(m),
  error: (m, e) => console.error(m, e ?? ""),
};
