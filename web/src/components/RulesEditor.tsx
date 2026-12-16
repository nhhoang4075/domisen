// Tạo, sửa, bật tắt, xóa luật "Nếu ... thì ..." (GET/POST/PUT/DELETE /api/rules). Mô tả: docs/server.md, "Luật người dùng tạo".

import { useEffect, useState } from "react";
import { ask } from "../confirm.ts";
import { api, del, post, put } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import { describeRule, fieldLabel, RULE_TEMPLATES, type Action, type Condition, type RuleInput, type UserRule } from "../rulesText.ts";
import { DEVICES, findDevice, isReadOnly, positionLabel } from "../shared.ts";
import { asSchedule, describeSchedule } from "../schedule.ts";
import { MODE_BUTTONS } from "./ModeBar.tsx";
import { ScheduleForm } from "./ScheduleForm.tsx";

type FieldType = "number" | "boolean" | "string";
interface FieldDevice {
  deviceId: string;
  label: string;
  fields: Record<string, FieldType>;
}

const OPS = [">", ">=", "<", "<=", "==", "!="] as const;
const OP_LABELS: Record<string, string> = { ">": "lớn hơn", ">=": "từ", "<": "nhỏ hơn", "<=": "tới", "==": "bằng", "!=": "khác" };
const CONTROLLABLE = DEVICES.filter((d) => !isReadOnly(d.kind));

const EMPTY_RULE: RuleInput = {
  name: "",
  enabled: true,
  conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 }],
  actions: [{ type: "command", deviceId: "living/fan", command: { on: true } }],
};

export function RulesEditor() {
  const [rules, setRules] = useState<UserRule[] | undefined>();
  const [fields, setFields] = useState<FieldDevice[]>([]);
  const [editing, setEditing] = useState<{ id?: number; rule: RuleInput } | undefined>();

  const load = () => api<{ rules: UserRule[] }>("/api/rules").then((r) => setRules(r.rules)).catch(reportError);
  useEffect(() => {
    load();
    api<{ devices: FieldDevice[] }>("/api/rules/fields").then((r) => setFields(r.devices)).catch(reportError);
  }, []);

  const save = async () => {
    if (!editing) return;
    try {
      if (editing.id === undefined) await post("/api/rules", editing.rule);
      else await put(`/api/rules/${editing.id}`, editing.rule);
      notify(`Đã lưu luật "${editing.rule.name}"`);
      setEditing(undefined);
      load();
    } catch (e) {
      reportError(e);
    }
  };
  const toggle = (r: UserRule) => put(`/api/rules/${r.id}`, { ...strip(r), enabled: !r.enabled }).then(load).catch(reportError);
  const remove = (r: UserRule) =>
    ask(`Xóa luật "${r.name}"?`, "Xóa luật").then((ok) => {
      if (ok) del(`/api/rules/${r.id}`).then(load).catch(reportError);
    });

  return (
    <section className="card">
      <header className="row">
        <h2>Luật tự tạo</h2>
        {!editing && (
          <button className="primary" onClick={() => setEditing({ rule: structuredClone(EMPTY_RULE) })}>
            Thêm luật
          </button>
        )}
      </header>
      <p className="muted">Luật chạy một lần khi mọi điều kiện vừa đúng, không chạy lặp khi điều kiện vẫn đúng.</p>

      {editing && <RuleForm value={editing.rule} fields={fields} onChange={(rule) => setEditing({ ...editing, rule })} onSave={save} onCancel={() => setEditing(undefined)} />}

      {!editing && (
        <div className="templates">
          <span className="muted">Luật mẫu:</span>
          {RULE_TEMPLATES.map((t) => (
            <button key={t.name} onClick={() => setEditing({ rule: structuredClone(t) })}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      {!editing && <ScheduleForm onSaved={load} />}

      {rules?.length === 0 && <p className="muted">Chưa có luật nào.</p>}
      <ul className="rules">
        {rules?.map((r) => (
          <li key={r.id} className={r.enabled ? "" : "disabled"}>
            <div>
              <strong>{r.name}</strong>
              <p className="muted">{scheduleText(r)}</p>
            </div>
            <div className="row">
              <button onClick={() => toggle(r)}>{r.enabled ? "Tắt luật" : "Bật luật"}</button>
              <button onClick={() => setEditing({ id: r.id, rule: strip(r) })}>Sửa</button>
              <button className="danger-btn" onClick={() => remove(r)}>
                Xóa
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Luật hẹn giờ thì ghi "Mỗi ngày lúc ...", luật khác ghi "Nếu ... thì ...". */
const scheduleText = (r: UserRule) => {
  const schedule = asSchedule(r);
  return schedule ? describeSchedule(schedule) : describeRule(r);
};

const strip = (r: UserRule): RuleInput => ({ name: r.name, enabled: r.enabled, conditions: r.conditions, actions: r.actions });

function RuleForm(props: { value: RuleInput; fields: FieldDevice[]; onChange: (r: RuleInput) => void; onSave: () => void; onCancel: () => void }) {
  const { value: rule, fields, onChange } = props;
  const setCondition = (i: number, c: Condition) => onChange({ ...rule, conditions: rule.conditions.map((x, j) => (j === i ? c : x)) });
  const setAction = (i: number, a: Action) => onChange({ ...rule, actions: rule.actions.map((x, j) => (j === i ? a : x)) });
  return (
    <form
      className="rule-form"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSave();
      }}
    >
      <label className="field">
        <span>Tên luật</span>
        <input type="text" value={rule.name} maxLength={60} required onChange={(e) => onChange({ ...rule, name: e.target.value })} />
      </label>
      <fieldset>
        <legend>Nếu (mọi điều kiện đều đúng)</legend>
        {rule.conditions.map((c, i) => (
          <div key={i} className="rule-row">
            <ConditionEditor value={c} fields={fields} onChange={(next) => setCondition(i, next)} />
            {rule.conditions.length > 1 && (
              <button type="button" onClick={() => onChange({ ...rule, conditions: rule.conditions.filter((_, j) => j !== i) })} aria-label="Bỏ điều kiện">
                ✕
              </button>
            )}
          </div>
        ))}
        {rule.conditions.length < 5 && (
          <button type="button" onClick={() => onChange({ ...rule, conditions: [...rule.conditions, { type: "time", from: "22:00", to: "06:00" }] })}>
            + Điều kiện
          </button>
        )}
      </fieldset>
      <fieldset>
        <legend>Thì</legend>
        {rule.actions.map((a, i) => (
          <div key={i} className="rule-row">
            <ActionEditor value={a} onChange={(next) => setAction(i, next)} />
            {rule.actions.length > 1 && (
              <button type="button" onClick={() => onChange({ ...rule, actions: rule.actions.filter((_, j) => j !== i) })} aria-label="Bỏ việc">
                ✕
              </button>
            )}
          </div>
        ))}
        {rule.actions.length < 5 && (
          <button type="button" onClick={() => onChange({ ...rule, actions: [...rule.actions, { type: "command", deviceId: "living/ceiling-light", command: { on: true } }] })}>
            + Việc
          </button>
        )}
      </fieldset>
      <p className="muted">{describeRule(rule)}</p>
      <div className="row">
        <label>
          <input type="checkbox" checked={rule.enabled} onChange={(e) => onChange({ ...rule, enabled: e.target.checked })} /> Bật luật
        </label>
        <span className="row">
          <button type="button" onClick={props.onCancel}>
            Hủy
          </button>
          <button className="primary">Lưu luật</button>
        </span>
      </div>
    </form>
  );
}

function ConditionEditor({ value, fields, onChange }: { value: Condition; fields: FieldDevice[]; onChange: (c: Condition) => void }) {
  const typeSelect = (
    <select
      value={value.type}
      onChange={(e) => {
        const t = e.target.value;
        if (t === "time") onChange({ type: "time", from: "22:00", to: "06:00" });
        else if (t === "mode") onChange({ type: "mode", mode: "away" });
        else onChange({ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 });
      }}
    >
      <option value="device">Thiết bị</option>
      <option value="time">Khung giờ</option>
      <option value="mode">Chế độ</option>
    </select>
  );
  if (value.type === "time") {
    return (
      <span className="rule-parts">
        {typeSelect} từ <input type="time" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} /> đến{" "}
        <input type="time" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
      </span>
    );
  }
  if (value.type === "mode") {
    return (
      <span className="rule-parts">
        {typeSelect} đang là <ModeSelect value={value.mode} onChange={(mode) => onChange({ ...value, mode })} />
      </span>
    );
  }
  const device = fields.find((f) => f.deviceId === value.deviceId);
  const fieldType = device?.fields[value.field] ?? "number";
  const defaultValue = (type: FieldType, deviceId: string): number | boolean | string =>
    type === "number" ? 0 : type === "boolean" ? true : (findDevice(deviceId)?.positions?.[0] ?? "");
  const pick = (deviceId: string, field: string) => {
    const type = fields.find((f) => f.deviceId === deviceId)?.fields[field] ?? "number";
    onChange({ type: "device", deviceId, field, op: type === "number" ? ">" : "==", value: defaultValue(type, deviceId) });
  };
  const positions = findDevice(value.deviceId)?.positions;
  return (
    <span className="rule-parts">
      {typeSelect}
      <select value={value.deviceId} onChange={(e) => pick(e.target.value, Object.keys(fields.find((f) => f.deviceId === e.target.value)?.fields ?? {})[0] ?? "")}>
        {fields.map((f) => (
          <option key={f.deviceId} value={f.deviceId}>
            {f.label}
          </option>
        ))}
      </select>
      <select value={value.field} onChange={(e) => pick(value.deviceId, e.target.value)}>
        {Object.keys(device?.fields ?? {}).map((f) => (
          <option key={f} value={f}>
            {fieldLabel(f)}
          </option>
        ))}
      </select>
      <select value={value.op} onChange={(e) => onChange({ ...value, op: e.target.value as Condition extends { op: infer O } ? O : never })}>
        {OPS.filter((op) => fieldType === "number" || op === "==" || op === "!=").map((op) => (
          <option key={op} value={op}>
            {OP_LABELS[op]}
          </option>
        ))}
      </select>
      {fieldType === "number" && <input type="number" step="any" value={Number(value.value)} onChange={(e) => onChange({ ...value, value: Number(e.target.value) })} />}
      {fieldType === "boolean" && (
        <select value={String(value.value)} onChange={(e) => onChange({ ...value, value: e.target.value === "true" })}>
          <option value="true">có</option>
          <option value="false">không</option>
        </select>
      )}
      {fieldType === "string" &&
        (positions ? (
          <select value={String(value.value)} onChange={(e) => onChange({ ...value, value: e.target.value })}>
            {positions.map((p) => (
              <option key={p} value={p}>
                {positionLabel(p)}
              </option>
            ))}
          </select>
        ) : (
          <input type="text" value={String(value.value)} onChange={(e) => onChange({ ...value, value: e.target.value })} />
        ))}
    </span>
  );
}

function ActionEditor({ value, onChange }: { value: Action; onChange: (a: Action) => void }) {
  const typeSelect = (
    <select
      value={value.type}
      onChange={(e) => {
        const t = e.target.value;
        if (t === "mode") onChange({ type: "mode", mode: "sleep" });
        else if (t === "notify") onChange({ type: "notify", message: "", severity: "info" });
        else onChange({ type: "command", deviceId: "living/ceiling-light", command: { on: true } });
      }}
    >
      <option value="command">Điều khiển</option>
      <option value="mode">Đổi chế độ</option>
      <option value="notify">Báo tin</option>
    </select>
  );
  if (value.type === "mode") {
    return (
      <span className="rule-parts">
        {typeSelect} sang <ModeSelect value={value.mode} onChange={(mode) => onChange({ ...value, mode })} />
      </span>
    );
  }
  if (value.type === "notify") {
    return (
      <span className="rule-parts">
        {typeSelect}
        <input type="text" placeholder="Nội dung" maxLength={120} value={value.message} onChange={(e) => onChange({ ...value, message: e.target.value })} />
        <select value={value.severity} onChange={(e) => onChange({ ...value, severity: e.target.value as "info" | "warning" | "alarm" })}>
          <option value="info">thông tin</option>
          <option value="warning">chú ý</option>
          <option value="alarm">nguy hiểm</option>
        </select>
      </span>
    );
  }
  const device = findDevice(value.deviceId);
  const cmd = value.command;
  const set = (patch: Record<string, unknown>) => onChange({ ...value, command: { ...cmd, ...patch } });
  return (
    <span className="rule-parts">
      {typeSelect}
      <select
        value={value.deviceId}
        onChange={(e) => {
          const next = findDevice(e.target.value);
          const command = next?.kind === "position" ? { position: next.positions?.[0] } : next?.kind === "display" ? { text: "" } : { on: true };
          onChange({ type: "command", deviceId: e.target.value, command, delaySeconds: value.delaySeconds });
        }}
      >
        {CONTROLLABLE.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
      {device && (device.kind === "dimmer" || device.kind === "switch") && (
        <select value={String(cmd.on !== false)} onChange={(e) => set({ on: e.target.value === "true" })}>
          <option value="true">bật</option>
          <option value="false">tắt</option>
        </select>
      )}
      {device && device.kind === "dimmer" && cmd.on !== false && (
        <label>
          mức <input type="number" min={0} max={100} value={typeof cmd.level === "number" ? cmd.level : ""} placeholder="giữ nguyên" onChange={(e) => set({ level: e.target.value === "" ? undefined : Number(e.target.value) })} />%
        </label>
      )}
      {device?.kind === "position" && (
        <select value={String(cmd.position)} onChange={(e) => set({ position: e.target.value })}>
          {device.positions?.map((p) => (
            <option key={p} value={p}>
              {positionLabel(p)}
            </option>
          ))}
        </select>
      )}
      {device?.kind === "display" && <input type="text" placeholder="Chữ (tối đa 16 ký tự)" maxLength={16} value={String(cmd.text ?? "")} onChange={(e) => set({ text: e.target.value })} />}
      <label>
        sau <input type="number" min={0} max={86400} value={value.delaySeconds ?? 0} onChange={(e) => onChange({ ...value, delaySeconds: Number(e.target.value) || undefined })} /> giây
      </label>
    </span>
  );
}

function ModeSelect({ value, onChange }: { value: string; onChange: (m: "home" | "sleep" | "guest" | "away") => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as "home" | "sleep" | "guest" | "away")}>
      {MODE_BUTTONS.map((m) => (
        <option key={m.id} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  );
}
