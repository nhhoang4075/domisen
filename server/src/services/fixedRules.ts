// Luật tự động cố định chạy trên server (luật tiện nghi, không phải an toàn; xem nguyên tắc ở docs/plan):
// trời tối thì bật đèn trần (sáng lại thì tắt), nóng thì bật quạt, mưa thì thu giàn phơi.
// Mô tả đầy đủ: docs/server.md, mục "Luật tự động cố định".

import type { Command } from "../core/commands.ts";
import type { Logger, Store } from "../core/ports.ts";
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
const CLOTHESLINE = "balcony/clothesline";
const LIGHT_SENSOR = "living/light-sensor";
const CLIMATE = "living/climate";
const RAIN = "balcony/rain";

export type FixedRuleName = keyof FixedRuleSettings;

export interface FixedRulesDeps {
  domisen: Domisen;
  store: Store;
  log: Logger;
  /** Chế độ có thể tạm dừng một luật (ví dụ đi ngủ thì không tự bật đèn trần). Trả true nếu được chạy. */
  allowed?: (rule: FixedRuleName) => boolean;
}

export class FixedRules implements Automation {
  private settings: FixedRuleSettings = structuredClone(DEFAULT_RULE_SETTINGS);
  /** Đèn trần, quạt đang bật do luật này: chỉ khi đó luật mới được tự tắt. Người dùng tự điều khiển thì bỏ. */
  private lightOwned = false;
  private fanOwned = false;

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
      case LIGHT_SENSOR:
        if (rising("dark")) await this.tryLightOn();
        else if (next.dark === false && prev?.dark === true) await this.lightOffWhenBright();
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

  private device(id: string): Record<string, unknown> | undefined {
    return this.deps.domisen.house.device(id);
  }

  private async tryLightOn(): Promise<void> {
    if (!this.allowed("autoLight")) return;
    if (this.device(LIGHT_SENSOR)?.dark !== true || this.device(LIGHT)?.on === true) return;
    const result = await this.deps.domisen.sendCommand(LIGHT, { on: true, level: this.settings.autoLight.level }, "rule", "trời tối");
    if (result.ok) this.lightOwned = true;
  }

  /** Sáng lại thì tắt đèn, chỉ khi chính luật này đã bật đèn. */
  private async lightOffWhenBright(): Promise<void> {
    if (!this.lightOwned) return;
    this.lightOwned = false;
    if (!this.allowed("autoLight") || this.device(LIGHT)?.on !== true) return;
    await this.deps.domisen.sendCommand(LIGHT, { on: false }, "rule", "trời sáng");
  }

  private releaseLight(): void {
    this.lightOwned = false;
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

  private async bringClotheslineIn(): Promise<void> {
    if (!this.allowed("autoClothesline") || this.device(CLOTHESLINE)?.position === "in") return;
    await this.deps.domisen.sendCommand(CLOTHESLINE, { position: "in" }, "rule", "trời mưa");
  }
}
