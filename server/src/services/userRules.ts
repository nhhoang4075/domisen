import { isDeepStrictEqual } from "node:util";
import type { Mode } from "../core/modes.ts";
import type { Clock, Logger, Store, Timers } from "../core/ports.ts";
import { checkRule, ruleHolds, type RuleContext, type UserRule } from "../core/userRules.ts";
import type { Automation, DeviceChange, Domisen } from "./domisen.ts";

export const TIME_CHECK_SECONDS = 30;
export const COOLDOWN_SECONDS = 2;

export interface UserRulesDeps {
  domisen: Domisen;
  store: Store;
  clock: Clock;
  timers: Timers;
  log: Logger;
  setMode: (mode: Mode) => Promise<void>;
  minuteOfDay?: (now: Date) => number;
}

export type RuleResult = { ok: true; rule: UserRule } | { ok: false; error: string; notFound?: boolean };

interface RuleState {
  rule: UserRule;
  holds: boolean;
  lastFired: number | undefined;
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
    const { name, enabled, conditions, actions } = old.rule;
    if (isDeepStrictEqual({ name, enabled, conditions, actions }, checked.rule)) return { ok: true, rule: old.rule };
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
    await this.evaluate(change.retained);
  }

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
        this.deps.log.warn(`Rule "${state.rule.name}" fired too often, skipping`);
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
                .catch((e) => this.deps.log.error(`Rule "${rule.name}" failed to send a delayed command`, e));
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
        this.deps.log.error(`Rule "${rule.name}" failed on action ${action.type}`, e);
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
        .catch((e) => this.deps.log.error("Time rule check failed", e))
        .finally(() => this.scheduleTick());
    });
  }
}
