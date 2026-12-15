// Chạy luật người dùng tạo trên web. Luật chạy khi điều kiện chuyển từ sai sang đúng (sườn lên), không
// chạy lại liên tục khi điều kiện vẫn đúng. Mô tả: docs/server.md, mục "Luật người dùng tạo".

import type { Mode } from "../core/modes.ts";
import type { Clock, Logger, Store, Timers } from "../core/ports.ts";
import { checkRule, ruleHolds, type RuleContext, type UserRule } from "../core/userRules.ts";
import type { Automation, DeviceChange, Domisen } from "./domisen.ts";

/** Luật có điều kiện giờ được xét lại mỗi bấy nhiêu giây. */
export const TIME_CHECK_SECONDS = 30;
/** Một luật chạy tối đa một lần trong bấy nhiêu giây, để hai luật không bật tắt qua lại mãi. */
export const COOLDOWN_SECONDS = 2;

export interface UserRulesDeps {
  domisen: Domisen;
  store: Store;
  clock: Clock;
  timers: Timers;
  log: Logger;
  /** Đổi chế độ (việc "mode" trong luật). */
  setMode: (mode: Mode) => Promise<void>;
  /** Số phút từ nửa đêm theo giờ máy chạy server. Test thay bằng hàm cố định. */
  minuteOfDay?: (now: Date) => number;
}

export type RuleResult = { ok: true; rule: UserRule } | { ok: false; error: string; notFound?: boolean };

interface RuleState {
  rule: UserRule;
  /** Kết quả lần xét trước. */
  holds: boolean;
  lastFired: number | undefined;
  /** Hủy các lệnh hẹn giờ của luật khi sửa, tắt hoặc xóa luật. */
  pending: Set<() => void>;
}

const localMinuteOfDay = (now: Date) => now.getHours() * 60 + now.getMinutes();

export class UserRules implements Automation {
  private readonly states = new Map<number, RuleState>();
  private cancelTick: (() => void) | undefined;
  private mode: string;

  constructor(private readonly deps: UserRulesDeps) {
    this.mode = deps.domisen.house.mode;
  }

  /** Đọc luật đã lưu, ghi nhận điều kiện hiện tại mà không chạy, rồi bắt đầu nghe chế độ và đồng hồ. */
  async load(): Promise<void> {
    for (const rule of await this.deps.store.listRules()) this.track(rule);
    this.deps.domisen.subscribe((message) => {
      if (message.type !== "mode" || message.mode === this.mode) return;
      this.mode = message.mode;
      void this.evaluate(false);
    });
    this.scheduleTick();
  }

  stop(): void {
    this.cancelTick?.();
    for (const state of this.states.values()) this.cancelPending(state);
  }

  list(): UserRule[] {
    return [...this.states.values()].map((s) => s.rule);
  }

  async add(body: unknown): Promise<RuleResult> {
    const checked = checkRule(body);
    if (!checked.ok) return checked;
    const rule = await this.deps.store.addRule(checked.rule);
    this.track(rule);
    return { ok: true, rule };
  }

  async update(id: number, body: unknown): Promise<RuleResult> {
    const old = this.states.get(id);
    if (!old) return { ok: false, error: `không có luật ${id}`, notFound: true };
    const checked = checkRule(body);
    if (!checked.ok) return checked;
    const rule = await this.deps.store.updateRule(id, checked.rule);
    if (!rule) return { ok: false, error: `không có luật ${id}`, notFound: true };
    this.cancelPending(old);
    this.track(rule);
    return { ok: true, rule };
  }

  async remove(id: number): Promise<boolean> {
    const state = this.states.get(id);
    if (state) this.cancelPending(state);
    this.states.delete(id);
    return this.deps.store.removeRule(id);
  }

  async onDeviceChange(change: DeviceChange): Promise<void> {
    // Tin retain lúc mới nối chỉ cập nhật "điều kiện đang đúng hay sai", không chạy luật.
    await this.evaluate(change.retained);
  }

  /** Thêm hoặc thay một luật, ghi nhận điều kiện hiện tại. Luật mới tạo khi điều kiện đã đúng sẽ đợi lần sau. */
  private track(rule: UserRule): void {
    const old = this.states.get(rule.id);
    this.states.set(rule.id, {
      rule,
      holds: rule.enabled && ruleHolds(rule, this.context()),
      lastFired: old?.lastFired,
      pending: new Set(),
    });
  }

  private context(): RuleContext {
    const house = this.deps.domisen.house;
    return {
      device: (id) => house.device(id),
      mode: this.mode,
      minuteOfDay: (this.deps.minuteOfDay ?? localMinuteOfDay)(this.deps.clock.now()),
    };
  }

  private async evaluate(silent: boolean): Promise<void> {
    const ctx = this.context();
    for (const state of [...this.states.values()]) {
      const holds = state.rule.enabled && ruleHolds(state.rule, ctx);
      const rising = holds && !state.holds;
      state.holds = holds;
      if (!rising || silent) continue;
      const now = this.deps.clock.now().getTime();
      if (state.lastFired !== undefined && now - state.lastFired < COOLDOWN_SECONDS * 1000) {
        this.deps.log.warn(`Luật "${state.rule.name}" chạy quá dày, bỏ qua lần này`);
        continue;
      }
      state.lastFired = now;
      await this.fire(state);
    }
  }

  private async fire(state: RuleState): Promise<void> {
    const { rule } = state;
    const domisen = this.deps.domisen;
    await domisen.record({ kind: "rule", severity: "info", message: `Luật "${rule.name}" chạy`, data: { ruleId: rule.id } });
    for (const action of rule.actions) {
      try {
        switch (action.type) {
          case "command": {
            const send = () => domisen.sendCommand(action.deviceId, action.command, "rule", rule.name);
            if (!action.delaySeconds) {
              await this.report(rule, await send());
              break;
            }
            const cancel = this.deps.timers.after(action.delaySeconds * 1000, () => {
              state.pending.delete(cancel);
              send()
                .then((r) => this.report(rule, r))
                .catch((e) => this.deps.log.error(`Luật "${rule.name}" lỗi khi gửi lệnh hẹn giờ`, e));
            });
            state.pending.add(cancel);
            break;
          }
          case "mode":
            await this.deps.setMode(action.mode);
            break;
          case "notify":
            await domisen.record({ kind: "rule-notify", severity: action.severity, message: action.message, data: { ruleId: rule.id } });
            break;
        }
      } catch (e) {
        this.deps.log.error(`Luật "${rule.name}" lỗi khi làm việc ${action.type}`, e);
      }
    }
  }

  private async report(rule: UserRule, result: Awaited<ReturnType<Domisen["sendCommand"]>>): Promise<void> {
    if (result.ok) return;
    await this.deps.domisen.record({
      kind: "rule",
      severity: "warning",
      message: `Luật "${rule.name}" không gửi được lệnh: ${result.error}`,
      data: { ruleId: rule.id },
    });
  }

  private cancelPending(state: RuleState): void {
    for (const cancel of state.pending) cancel();
    state.pending.clear();
  }

  private scheduleTick(): void {
    this.cancelTick = this.deps.timers.after(TIME_CHECK_SECONDS * 1000, () => {
      this.evaluate(false)
        .catch((e) => this.deps.log.error("Lỗi khi xét luật theo giờ", e))
        .finally(() => this.scheduleTick());
    });
  }
}
