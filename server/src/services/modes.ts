// Chế độ một chạm, thẻ từ ở cửa và chống trộm khi vắng nhà.
// Mô tả: docs/server.md, mục "Chế độ", "Thẻ từ" và "Chống trộm".

import type { Command } from "../core/commands.ts";
import {
  ARM_DELAY_SECONDS,
  DEFAULT_MODE,
  DOOR_AUTO_CLOSE_SECONDS,
  isMode,
  modeActions,
  modeLabel,
  parseModePayload,
  pausedRules,
  type Mode,
} from "../core/modes.ts";
import type { Clock, Logger, Store, Timers } from "../core/ports.ts";
import { MODE_STATE } from "../core/topics.ts";
import type { Automation, CommandSource, DeviceChange, Domisen } from "./domisen.ts";

export const MODE_KEY = "mode";

const DOOR = "entrance/door";
const DISPLAY = "entrance/display";
const ALARM = "house/alarm";
const CARD_READER = "entrance/card-reader";
const WINDOW = "bedroom/window";
const MOTION = "living/motion";
const GAS = "kitchen/gas";

/** Chữ "Thẻ không hợp lệ" trên màn hình cửa hiện bấy nhiêu giây rồi trả lại chữ cũ. */
export const INVALID_CARD_SECONDS = 5;

/** Ai đổi chế độ, để ghi nhật ký. */
export type ModeSource = "web" | "mqtt" | "card" | "rule";

const MODE_SOURCE_LABELS: Record<ModeSource, string> = {
  web: "từ web",
  mqtt: "qua MQTT",
  card: "quẹt thẻ",
  rule: "do luật",
};

export interface HomeModesDeps {
  domisen: Domisen;
  store: Store;
  clock: Clock;
  timers: Timers;
  log: Logger;
}

export class HomeModes implements Automation {
  private mode: Mode = DEFAULT_MODE;
  /** Lúc chống trộm bắt đầu canh (bật "Vắng nhà" cộng thời gian chờ). Không ở "Vắng nhà" thì undefined. */
  private armedAt: number | undefined;
  private cancelDoorClose: (() => void) | undefined;
  private cancelDisplayRestore: (() => void) | undefined;
  private lastUnknownCard: { uid: string; at: string } | undefined;

  constructor(private readonly deps: HomeModesDeps) {}

  /** Đọc chế độ đã lưu và báo cho mọi nơi (retain), không gửi lệnh thiết bị. */
  async load(): Promise<void> {
    const saved = await this.deps.store.getSetting<string>(MODE_KEY);
    this.mode = isMode(saved) ? saved : DEFAULT_MODE;
    if (this.mode === "away") this.armedAt = this.now();
    this.deps.domisen.house.mode = this.mode;
    this.publishMode();
  }

  current(): Mode {
    return this.mode;
  }

  /** Luật tự động cố định nào được chạy trong chế độ hiện tại. */
  allows(rule: string): boolean {
    return !pausedRules(this.mode).includes(rule);
  }

  unknownCard(): { uid: string; at: string } | undefined {
    return this.lastUnknownCard;
  }

  /** Vào chế độ và gửi lệnh của chế độ đó. Chọn lại chế độ đang ở thì làm lại từ đầu (ví dụ mở cửa lần nữa). */
  async setMode(mode: Mode, source: ModeSource): Promise<void> {
    const prev = this.mode;
    this.mode = mode;
    this.deps.domisen.house.mode = mode;
    try {
      await this.deps.store.setSetting(MODE_KEY, mode);
    } catch (e) {
      this.deps.log.error("Không lưu được chế độ", e);
    }
    this.publishMode();
    this.deps.domisen.emit({ type: "mode", mode });
    await this.deps.domisen.record({
      kind: "mode",
      severity: "info",
      message: `Chế độ ${modeLabel(mode)} (${MODE_SOURCE_LABELS[source]})`,
      data: { mode, prev, source },
    });

    if (prev === "away" && mode !== "away") await this.disarm();
    if (mode === "away") await this.arm();

    for (const action of modeActions(mode)) {
      await this.deps.domisen.sendCommand(action.deviceId, action.command, "mode", modeLabel(mode));
    }
    if (mode === "home") this.scheduleDoorClose();
  }

  async onModeSet(payload: string): Promise<void> {
    const mode = parseModePayload(payload);
    if (!mode) {
      this.deps.log.warn(`Bỏ qua chế độ lạ ở domisen/mode/set: ${payload}`);
      return;
    }
    await this.setMode(mode, "mqtt");
  }

  onCommand(deviceId: string, _command: Command, source: CommandSource): void {
    // Người dùng tự đóng mở cửa thì thôi hẹn giờ đóng cửa.
    if (deviceId === DOOR && source !== "mode") {
      this.cancelDoorClose?.();
      this.cancelDoorClose = undefined;
    }
    if (deviceId === DISPLAY && source !== "security") {
      this.cancelDisplayRestore?.();
      this.cancelDisplayRestore = undefined;
    }
  }

  async onDeviceChange(change: DeviceChange): Promise<void> {
    if (change.retained) return;
    const { deviceId, prev, next } = change;
    if (deviceId === CARD_READER && typeof next.uid === "string") {
      await this.handleCard(next.uid.toUpperCase());
    }
    if (deviceId === WINDOW && next.open === true && prev?.open !== true) {
      await this.intrusion("cửa sổ phòng ngủ mở");
    }
    if (deviceId === MOTION && next.motion === true && prev?.motion !== true) {
      await this.intrusion("có chuyển động trong phòng khách");
    }
  }

  /** Bật hoặc tắt giả lập rò gas cho buổi demo (khi không được dùng bật lửa gas thật). */
  async simulateGas(on: boolean): Promise<void> {
    const domisen = this.deps.domisen;
    domisen.setAlert("gas-demo", on ? { severity: "alarm", message: "Giả lập rò gas (demo)" } : null);
    await domisen.record({
      kind: "gas",
      severity: on ? "alarm" : "info",
      deviceId: GAS,
      message: on ? "Giả lập rò gas: bật còi và quạt hút" : "Tắt giả lập rò gas",
      data: { simulated: true },
    });
    await domisen.sendCommand(ALARM, { on }, "security", "giả lập gas");
    await domisen.sendCommand("kitchen/exhaust-fan", { on }, "security", "giả lập gas");
  }

  private async handleCard(uid: string): Promise<void> {
    const domisen = this.deps.domisen;
    const card = await this.deps.store.findCard(uid);
    const at = this.deps.clock.now().toISOString();
    domisen.emit({ type: "card", uid, known: card !== undefined, name: card?.name ?? null, at });
    if (card) {
      await domisen.record({
        kind: "card",
        severity: "info",
        deviceId: CARD_READER,
        message: `Quẹt thẻ đã đăng ký "${card.name}" ở cửa`,
        data: { uid },
      });
      await this.setMode("home", "card");
      return;
    }
    this.lastUnknownCard = { uid, at };
    await domisen.record({
      kind: "card",
      severity: "warning",
      deviceId: CARD_READER,
      message: `Quẹt thẻ lạ ${uid} ở cửa`,
      data: { uid },
    });
    await this.showBriefly("Thẻ không\nhợp lệ");
  }

  /** Hiện chữ trên màn hình cửa một lúc rồi trả lại chữ cũ. */
  private async showBriefly(text: string): Promise<void> {
    const domisen = this.deps.domisen;
    const before = domisen.house.device(DISPLAY)?.text;
    const result = await domisen.sendCommand(DISPLAY, { text }, "security", "thẻ lạ");
    if (!result.ok) return;
    this.cancelDisplayRestore?.();
    this.cancelDisplayRestore = this.deps.timers.after(INVALID_CARD_SECONDS * 1000, () => {
      this.cancelDisplayRestore = undefined;
      domisen
        .sendCommand(DISPLAY, { text: typeof before === "string" ? before : "" }, "security", "trả lại chữ cũ")
        .catch((e) => this.deps.log.error("Không trả lại được chữ trên màn hình", e));
    });
  }

  private async arm(): Promise<void> {
    this.armedAt = this.now() + ARM_DELAY_SECONDS * 1000;
    if (this.deps.domisen.house.device(WINDOW)?.open === true) {
      await this.deps.domisen.record({
        kind: "intrusion",
        severity: "warning",
        deviceId: WINDOW,
        message: "Cửa sổ phòng ngủ đang mở lúc bật Vắng nhà",
      });
    }
  }

  /** Thôi canh: xóa cảnh báo đột nhập và tắt còi nếu còi đang kêu vì đột nhập (không tắt khi đang có gas). */
  private async disarm(): Promise<void> {
    this.armedAt = undefined;
    if (!this.deps.domisen.alerts.has("intrusion")) return;
    this.deps.domisen.setAlert("intrusion", null);
    if (this.deps.domisen.house.device(GAS)?.alarm === true) return;
    await this.deps.domisen.sendCommand(ALARM, { on: false }, "security", "thôi canh chống trộm");
  }

  private async intrusion(what: string): Promise<void> {
    if (this.mode !== "away" || this.armedAt === undefined || this.now() < this.armedAt) return;
    const domisen = this.deps.domisen;
    const message = `Đột nhập khi vắng nhà: ${what}`;
    domisen.setAlert("intrusion", { severity: "alarm", message });
    await domisen.record({ kind: "intrusion", severity: "alarm", message });
    await domisen.sendCommand(ALARM, { on: true }, "security", "đột nhập");
  }

  private scheduleDoorClose(): void {
    this.cancelDoorClose?.();
    this.cancelDoorClose = this.deps.timers.after(DOOR_AUTO_CLOSE_SECONDS * 1000, () => {
      this.cancelDoorClose = undefined;
      if (this.deps.domisen.house.device(DOOR)?.position === "closed") return;
      this.deps.domisen
        .sendCommand(DOOR, { position: "closed" }, "mode", "tự đóng cửa")
        .catch((e) => this.deps.log.error("Không đóng được cửa", e));
    });
  }

  private publishMode(): void {
    this.deps.domisen.publish(MODE_STATE, JSON.stringify({ mode: this.mode }), true);
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }
}
