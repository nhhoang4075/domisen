// Luật tự động cố định chạy trên server (luật tiện nghi, không phải an toàn; xem nguyên tắc ở docs/plan):
// trời tối và có người thì bật đèn trần, nóng thì bật quạt, tối thì đóng rèm, mưa thì thu giàn phơi.
// Mô tả đầy đủ: docs/server.md, mục "Luật tự động cố định".

import type { Command } from "../core/commands.ts";
import type { Clock, Logger, Store, Timers } from "../core/ports.ts";
import {
  DEFAULT_RULE_SETTINGS,
  loadRuleSettings,
  mergeRuleSettings,
  type FixedRuleSettings,
  type SettingsResult,
} from "../core/ruleSettings.ts";
import type { Automation, CommandSource, DeviceChange, Domisen } from "./domisen.ts";

export const RULE_SETTINGS_KEY = "fixed-rules";

const LIGHT = "living/ceiling-light";
const FAN = "living/fan";
const CURTAIN = "living/curtain";
const CLOTHESLINE = "balcony/clothesline";
const MOTION = "living/motion";
const LIGHT_SENSOR = "living/light-sensor";
const CLIMATE = "living/climate";
const RAIN = "balcony/rain";

export type FixedRuleName = keyof FixedRuleSettings;

export interface FixedRulesDeps {
  domisen: Domisen;
  store: Store;
  clock: Clock;
  timers: Timers;
  log: Logger;
  /** Chế độ có thể tạm dừng một luật (ví dụ đi ngủ thì không tự bật đèn trần). Trả true nếu được chạy. */
  allowed?: (rule: FixedRuleName) => boolean;
}

export class FixedRules implements Automation {
  private settings: FixedRuleSettings = structuredClone(DEFAULT_RULE_SETTINGS);
  /** Đèn trần, quạt đang bật do luật này: chỉ khi đó luật mới được tự tắt. Người dùng tự điều khiển thì bỏ. */
  private lightOwned = false;
  private fanOwned = false;
  private cancelLightOff: (() => void) | undefined;
  /** Lần cuối thấy có người (PIR báo chuyển động, hoặc lúc PIR vừa hết chuyển động). */
  private lastPresence: number | undefined;

  constructor(private readonly deps: FixedRulesDeps) {}

  async load(): Promise<void> {
    this.settings = loadRuleSettings(await this.deps.store.getSetting(RULE_SETTINGS_KEY));
  }

  getSettings(): FixedRuleSettings {
    return structuredClone(this.settings);
  }

  async updateSettings(patch: unknown): Promise<SettingsResult> {
    const result = mergeRuleSettings(this.settings, patch);
    if (!result.ok) return result;
    await this.deps.store.setSetting(RULE_SETTINGS_KEY, result.settings);
    this.settings = result.settings;
    if (!this.settings.autoLight.enabled) this.releaseLight();
    if (!this.settings.autoFan.enabled) this.fanOwned = false;
    return result;
  }

  onCommand(deviceId: string, _command: Command, source: CommandSource): void {
    if (source === "rule") return;
    if (deviceId === LIGHT) this.releaseLight();
    if (deviceId === FAN) this.fanOwned = false;
  }

  async onDeviceChange(change: DeviceChange): Promise<void> {
    const { deviceId, prev, next, retained } = change;
    // Tin retain là trạng thái cũ lúc server mới nối, không phải sự kiện mới: chỉ ghi nhớ, không hành động.
    if (retained) return;
    const rising = (field: string) => next[field] === true && prev?.[field] !== true;

    switch (deviceId) {
      case MOTION:
        if (next.motion === true) {
          this.lastPresence = this.now();
          this.cancelLightOff?.();
          this.cancelLightOff = undefined;
          await this.tryLightOn();
        } else if (next.motion === false && prev?.motion === true) {
          this.lastPresence = this.now();
          this.scheduleLightOff();
        }
        break;
      case LIGHT_SENSOR:
        if (rising("dark")) {
          await this.tryLightOn();
          await this.closeCurtain();
        }
        break;
      case LIGHT:
        // Đèn tắt bằng bất cứ cách nào (nút chạm trên tường, MQTTX...) thì luật không giữ đèn nữa.
        if (next.on === false) this.releaseLight();
        break;
      case FAN:
        if (next.on === false) this.fanOwned = false;
        break;
      case CLIMATE:
        await this.checkFan(next.temp);
        break;
      case RAIN:
        if (rising("raining")) await this.bringClotheslineIn();
        break;
    }
  }

  private allowed(rule: FixedRuleName): boolean {
    return this.settings[rule].enabled && (this.deps.allowed?.(rule) ?? true);
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }

  private device(id: string): Record<string, unknown> | undefined {
    return this.deps.domisen.house.device(id);
  }

  /** Có người: PIR đang báo chuyển động, hoặc mới hết chuyển động chưa quá `offAfterMinutes`. */
  private present(): boolean {
    if (this.device(MOTION)?.motion === true) return true;
    if (this.lastPresence === undefined) return false;
    return this.now() - this.lastPresence < this.settings.autoLight.offAfterMinutes * 60_000;
  }

  private async tryLightOn(): Promise<void> {
    if (!this.allowed("autoLight")) return;
    if (this.device(LIGHT_SENSOR)?.dark !== true || !this.present()) return;
    if (this.device(LIGHT)?.on === true) return;
    const result = await this.deps.domisen.sendCommand(
      LIGHT,
      { on: true, level: this.settings.autoLight.level },
      "rule",
      "trời tối và có người",
    );
    if (!result.ok) return;
    this.lightOwned = true;
    if (this.device(MOTION)?.motion !== true) this.scheduleLightOff();
  }

  /** Hết người `offAfterMinutes` phút thì tắt đèn, chỉ khi chính luật này đã bật đèn. */
  private scheduleLightOff(): void {
    if (!this.lightOwned) return;
    this.cancelLightOff?.();
    const elapsed = this.lastPresence === undefined ? 0 : this.now() - this.lastPresence;
    const wait = Math.max(0, this.settings.autoLight.offAfterMinutes * 60_000 - elapsed);
    this.cancelLightOff = this.deps.timers.after(wait, () => {
      this.cancelLightOff = undefined;
      if (!this.lightOwned || this.device(MOTION)?.motion === true) return;
      this.lightOwned = false;
      if (this.device(LIGHT)?.on !== true) return;
      this.deps.domisen
        .sendCommand(LIGHT, { on: false }, "rule", "hết người")
        .catch((e) => this.deps.log.error("Không tắt được đèn trần", e));
    });
  }

  private releaseLight(): void {
    this.lightOwned = false;
    this.cancelLightOff?.();
    this.cancelLightOff = undefined;
  }

  private async checkFan(temp: unknown): Promise<void> {
    if (typeof temp !== "number" || !this.allowed("autoFan")) return;
    const { onAtOrAbove, offBelow, level } = this.settings.autoFan;
    const fanOn = this.device(FAN)?.on === true;
    if (temp >= onAtOrAbove && !fanOn) {
      const result = await this.deps.domisen.sendCommand(FAN, { on: true, level }, "rule", `nóng ${temp}°C`);
      if (result.ok) this.fanOwned = true;
    } else if (temp < offBelow && fanOn && this.fanOwned) {
      const result = await this.deps.domisen.sendCommand(FAN, { on: false }, "rule", `mát ${temp}°C`);
      if (result.ok) this.fanOwned = false;
    }
  }

  private async closeCurtain(): Promise<void> {
    if (!this.allowed("autoCurtain") || this.device(CURTAIN)?.position === "closed") return;
    await this.deps.domisen.sendCommand(CURTAIN, { position: "closed" }, "rule", "trời tối");
  }

  private async bringClotheslineIn(): Promise<void> {
    if (!this.allowed("autoClothesline") || this.device(CLOTHESLINE)?.position === "in") return;
    await this.deps.domisen.sendCommand(CLOTHESLINE, { position: "in" }, "rule", "trời mưa");
  }
}
