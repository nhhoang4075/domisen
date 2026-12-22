// Tab Tự động: luật có sẵn của server, luật do người dùng tạo ("Nếu ... thì ...", hẹn giờ).
// Mô tả API: docs/server.md, "Luật người dùng tạo". Luật chạy một lần khi mọi điều kiện chuyển từ sai sang đúng.

import { useEffect, useState } from "react";
import { api, del, post, put } from "../api.ts";
import { ask } from "../confirm.ts";
import { Icon } from "../icons.tsx";
import { MODE_BUTTONS } from "../modes.ts";
import { notify, reportError } from "../notify.ts";
import { describeAction, describeCondition, fieldLabel, RULE_TEMPLATES, type Action, type Condition, type RuleInput, type UserRule } from "../rulesText.ts";
import { asSchedule } from "../schedule.ts";
import { DEVICES, findDevice, isReadOnly, positionLabel } from "../shared.ts";
import { IconButton, Modal, PageHead, Panel, Select, Switch, Tag, type Option } from "../ui.tsx";
import { FixedRules } from "./FixedRules.tsx";
import { ScheduleDialog } from "./ScheduleForm.tsx";

type FieldType = "number" | "boolean" | "string";
interface FieldDevice {
  deviceId: string;
  label: string;
  fields: Record<string, FieldType>;
}

type DeviceCondition = Extract<Condition, { type: "device" }>;
type Op = DeviceCondition["op"];
type ModeKey = "home" | "sleep" | "guest" | "away";

const OPS: Op[] = [">", ">=", "<", "<=", "==", "!="];
const OP_LABELS: Record<string, string> = { ">": "lớn hơn", ">=": "từ", "<": "nhỏ hơn", "<=": "tới", "==": "bằng", "!=": "khác" };
const CONTROLLABLE = DEVICES.filter((d) => !isReadOnly(d.kind));
const MODE_OPTIONS: Option<ModeKey>[] = MODE_BUTTONS.map((m) => ({ value: m.id, label: m.label }));

const EMPTY_RULE: RuleInput = {
  name: "",
  enabled: true,
  conditions: [{ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 }],
  actions: [{ type: "command", deviceId: "living/fan", command: { on: true } }],
};

const strip = (r: UserRule): RuleInput => ({ name: r.name, enabled: r.enabled, conditions: r.conditions, actions: r.actions });
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Hai nhóm chip nối bằng mũi tên: điều kiện, rồi việc làm. */
export function Flow({ conditions, actions }: { conditions: string[]; actions: string[] }) {
  return (
    <span className="flow">
      {conditions.map((c) => (
        <span key={c} className="cnd">
          {c}
        </span>
      ))}
      <Icon name="arrow" size={14} />
      {actions.map((a) => (
        <span key={a} className="act">
          {upper(a)}
        </span>
      ))}
    </span>
  );
}

/** Luật hẹn giờ thì nói "Mỗi ngày 22:00", luật khác liệt kê từng điều kiện. */
export function ruleFlow(r: Pick<RuleInput, "conditions" | "actions">): { conditions: string[]; actions: string[]; schedule: boolean } {
  const schedule = asSchedule(r);
  if (schedule) return { conditions: [`Mỗi ngày ${schedule.time}`], actions: [describeAction(schedule.action)], schedule: true };
  return { conditions: r.conditions.map(describeCondition), actions: r.actions.map(describeAction), schedule: false };
}

export function RulesEditor() {
  const [rules, setRules] = useState<UserRule[] | undefined>();
  const [fields, setFields] = useState<FieldDevice[]>([]);
  const [editing, setEditing] = useState<{ id?: number; rule: RuleInput } | undefined>();
  const [scheduling, setScheduling] = useState(false);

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
  const remove = (id: number, name: string) =>
    ask(`Xoá luật "${name}"? Luật sẽ không chạy nữa.`).then((ok) => {
      if (!ok) return;
      del(`/api/rules/${id}`)
        .then(() => (setEditing(undefined), load()))
        .catch(reportError);
    });

  const enabled = rules?.filter((r) => r.enabled).length ?? 0;
  return (
    <>
      <PageHead title="Tự động" sub="Chạy một lần mỗi khi đúng điều kiện.">
        <button type="button" className="btn ink" onClick={() => setEditing({ rule: structuredClone(EMPTY_RULE) })}>
          <Icon name="plus" size={16} />
          Thêm luật
        </button>
      </PageHead>
      <div className="grid2">
        <FixedRules />
        <Panel title="Của bạn" tag={rules && rules.length > 0 ? <Tag>{enabled}/{rules.length} đang bật</Tag> : undefined}>
          {rules?.length === 0 && <p className="sub">Chưa có luật nào.</p>}
          <div className="rulelist">
            {rules?.map((r) => {
              const flow = ruleFlow(r);
              return (
                <div key={r.id} className={`rule ${r.enabled ? "" : "off"}`}>
                  <span className={`chipic ${flow.schedule ? "" : "ok"}`}>
                    <Icon name={flow.schedule ? "clock" : "rules"} size={18} />
                  </span>
                  <div className="t">
                    <b>{r.name}</b>
                    <Flow conditions={flow.conditions} actions={flow.actions} />
                  </div>
                  <Switch on={r.enabled} label={r.name} onChange={() => toggle(r)} />
                  <IconButton icon="sliders" label={`Sửa luật ${r.name}`} onClick={() => setEditing({ id: r.id, rule: strip(r) })} />
                </div>
              );
            })}
          </div>
          <p className="eyebrow tplhead">Bắt đầu từ mẫu</p>
          <div className="templates">
            {RULE_TEMPLATES.map((t) => (
              <button key={t.name} type="button" className="tpl" onClick={() => setEditing({ rule: structuredClone(t) })}>
                {t.name}
              </button>
            ))}
            <button type="button" className="tpl" onClick={() => setScheduling(true)}>
              Hẹn giờ
            </button>
          </div>
        </Panel>
      </div>
      {editing && <RuleDialog id={editing.id} value={editing.rule} fields={fields} onChange={(rule) => setEditing({ ...editing, rule })} onSave={save} onDelete={() => editing.id !== undefined && remove(editing.id, editing.rule.name)} onClose={() => setEditing(undefined)} />}
      {scheduling && <ScheduleDialog onClose={() => setScheduling(false)} onSaved={load} />}
    </>
  );
}

function RuleDialog(props: { id?: number; value: RuleInput; fields: FieldDevice[]; onChange: (r: RuleInput) => void; onSave: () => void; onDelete: () => void; onClose: () => void }) {
  const { value: rule, fields, onChange } = props;
  const setCondition = (i: number, c: Condition) => onChange({ ...rule, conditions: rule.conditions.map((x, j) => (j === i ? c : x)) });
  const setAction = (i: number, a: Action) => onChange({ ...rule, actions: rule.actions.map((x, j) => (j === i ? a : x)) });
  const title = props.id === undefined ? "Luật mới" : "Sửa luật";
  const flow = ruleFlow(rule);
  return (
    <Modal title={title} onClose={props.onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave();
        }}
      >
        <div className="head">
          <h2>{title}</h2>
          <IconButton icon="x" label="Đóng" onClick={props.onClose} />
        </div>
        <label className="field">
          Tên luật
          <input className="input" type="text" value={rule.name} maxLength={60} required onChange={(e) => onChange({ ...rule, name: e.target.value })} />
        </label>
        <div className="blk">
          <p className="eyebrow">Nếu (mọi điều kiện đều đúng)</p>
          {rule.conditions.map((c, i) => (
            <div key={i} className="cond">
              <ConditionEditor value={c} fields={fields} onChange={(next) => setCondition(i, next)} />
              {rule.conditions.length > 1 && <IconButton icon="x" size={16} label="Bỏ điều kiện" onClick={() => onChange({ ...rule, conditions: rule.conditions.filter((_, j) => j !== i) })} />}
            </div>
          ))}
          {rule.conditions.length < 5 && (
            <button type="button" className="btn sm ghost addbtn" onClick={() => onChange({ ...rule, conditions: [...rule.conditions, { type: "time", from: "22:00", to: "06:00" }] })}>
              <Icon name="plus" size={14} />
              Thêm điều kiện
            </button>
          )}
        </div>
        <div className="blk">
          <p className="eyebrow">Thì</p>
          {rule.actions.map((a, i) => (
            <div key={i} className="cond">
              <ActionEditor value={a} onChange={(next) => setAction(i, next)} />
              {rule.actions.length > 1 && <IconButton icon="x" size={16} label="Bỏ việc" onClick={() => onChange({ ...rule, actions: rule.actions.filter((_, j) => j !== i) })} />}
            </div>
          ))}
          {rule.actions.length < 5 && (
            <button type="button" className="btn sm ghost addbtn" onClick={() => onChange({ ...rule, actions: [...rule.actions, { type: "command", deviceId: "living/ceiling-light", command: { on: true } }] })}>
              <Icon name="plus" size={14} />
              Thêm việc
            </button>
          )}
        </div>
        <div className="blk">
          <p className="eyebrow">Xem trước</p>
          <Flow conditions={flow.conditions} actions={flow.actions} />
        </div>
        <div className="foot">
          {props.id !== undefined && (
            <button type="button" className="btn danger left" onClick={props.onDelete}>
              Xoá luật
            </button>
          )}
          <button type="button" className="btn ghost" onClick={props.onClose}>
            Huỷ
          </button>
          <button className="btn ink">Lưu luật</button>
        </div>
      </form>
    </Modal>
  );
}

const CONDITION_TYPES: Option<Condition["type"]>[] = [
  { value: "device", label: "Thiết bị" },
  { value: "time", label: "Khung giờ" },
  { value: "mode", label: "Chế độ" },
];

function ConditionEditor({ value, fields, onChange }: { value: Condition; fields: FieldDevice[]; onChange: (c: Condition) => void }) {
  const typeSelect = (
    <Select
      label="Loại điều kiện"
      value={value.type}
      options={CONDITION_TYPES}
      onChange={(t) => {
        if (t === "time") onChange({ type: "time", from: "22:00", to: "06:00" });
        else if (t === "mode") onChange({ type: "mode", mode: "away" });
        else onChange({ type: "device", deviceId: "living/climate", field: "temp", op: ">", value: 30 });
      }}
    />
  );
  if (value.type === "time") {
    return (
      <>
        {typeSelect}từ <input className="input time" type="time" aria-label="Từ giờ" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} /> đến{" "}
        <input className="input time" type="time" aria-label="Đến giờ" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
      </>
    );
  }
  if (value.type === "mode") {
    return (
      <>
        {typeSelect}đang là <Select<ModeKey> label="Chế độ" value={value.mode} options={MODE_OPTIONS} onChange={(mode) => onChange({ ...value, mode })} />
      </>
    );
  }
  const device = fields.find((f) => f.deviceId === value.deviceId);
  const fieldType = device?.fields[value.field] ?? "number";
  const defaultValue = (type: FieldType, deviceId: string): number | boolean | string => (type === "number" ? 0 : type === "boolean" ? true : (findDevice(deviceId)?.positions?.[0] ?? ""));
  const pick = (deviceId: string, field: string) => {
    const type = fields.find((f) => f.deviceId === deviceId)?.fields[field] ?? "number";
    onChange({ type: "device", deviceId, field, op: type === "number" ? ">" : "==", value: defaultValue(type, deviceId) });
  };
  const positions = findDevice(value.deviceId)?.positions;
  return (
    <>
      {typeSelect}
      <Select label="Thiết bị" value={value.deviceId} options={fields.map((f) => ({ value: f.deviceId, label: f.label }))} onChange={(id) => pick(id, Object.keys(fields.find((f) => f.deviceId === id)?.fields ?? {})[0] ?? "")} />
      <Select label="Số đo" value={value.field} options={Object.keys(device?.fields ?? {}).map((f) => ({ value: f, label: fieldLabel(f) }))} onChange={(f) => pick(value.deviceId, f)} />
      <Select<Op> label="So sánh" value={value.op} options={OPS.filter((op) => fieldType === "number" || op === "==" || op === "!=").map((op) => ({ value: op, label: OP_LABELS[op]! }))} onChange={(op) => onChange({ ...value, op })} />
      {fieldType === "number" && <input className="input num" type="number" step="any" aria-label="Giá trị" value={Number(value.value)} onChange={(e) => onChange({ ...value, value: Number(e.target.value) })} />}
      {fieldType === "boolean" && (
        <Select label="Giá trị" value={String(value.value)} options={[{ value: "true", label: "có" }, { value: "false", label: "không" }]} onChange={(v) => onChange({ ...value, value: v === "true" })} />
      )}
      {fieldType === "string" &&
        (positions ? (
          <Select label="Giá trị" value={String(value.value)} options={positions.map((p) => ({ value: p, label: positionLabel(p) }))} onChange={(v) => onChange({ ...value, value: v })} />
        ) : (
          <input className="input" type="text" aria-label="Giá trị" value={String(value.value)} onChange={(e) => onChange({ ...value, value: e.target.value })} />
        ))}
    </>
  );
}

const ACTION_TYPES: Option<Action["type"]>[] = [
  { value: "command", label: "Điều khiển" },
  { value: "mode", label: "Đổi chế độ" },
  { value: "notify", label: "Báo tin" },
];
const SEVERITIES: Option<"info" | "warning" | "alarm">[] = [
  { value: "info", label: "thông tin" },
  { value: "warning", label: "chú ý" },
  { value: "alarm", label: "nguy hiểm" },
];

function ActionEditor({ value, onChange }: { value: Action; onChange: (a: Action) => void }) {
  const typeSelect = (
    <Select
      label="Loại việc"
      value={value.type}
      options={ACTION_TYPES}
      onChange={(t) => {
        if (t === "mode") onChange({ type: "mode", mode: "sleep" });
        else if (t === "notify") onChange({ type: "notify", message: "", severity: "info" });
        else onChange({ type: "command", deviceId: "living/ceiling-light", command: { on: true } });
      }}
    />
  );
  if (value.type === "mode") {
    return (
      <>
        {typeSelect}sang <Select<ModeKey> label="Chế độ" value={value.mode} options={MODE_OPTIONS} onChange={(mode) => onChange({ ...value, mode })} />
      </>
    );
  }
  if (value.type === "notify") {
    return (
      <>
        {typeSelect}
        <input className="input grow" type="text" placeholder="Nội dung" aria-label="Nội dung tin" maxLength={120} value={value.message} onChange={(e) => onChange({ ...value, message: e.target.value })} />
        <Select label="Mức tin" value={value.severity} options={SEVERITIES} onChange={(severity) => onChange({ ...value, severity })} />
      </>
    );
  }
  const device = findDevice(value.deviceId);
  const cmd = value.command;
  const set = (patch: Record<string, unknown>) => onChange({ ...value, command: { ...cmd, ...patch } });
  return (
    <>
      {typeSelect}
      <Select
        label="Thiết bị"
        value={value.deviceId}
        options={CONTROLLABLE.map((d) => ({ value: d.id, label: d.label }))}
        onChange={(id) => {
          const next = findDevice(id);
          const command = next?.kind === "position" ? { position: next.positions?.[0] } : next?.kind === "display" ? { text: "" } : { on: true };
          onChange({ type: "command", deviceId: id, command, delaySeconds: value.delaySeconds });
        }}
      />
      {device && (device.kind === "dimmer" || device.kind === "switch") && (
        <Select label="Bật hay tắt" value={String(cmd.on !== false)} options={[{ value: "true", label: "bật" }, { value: "false", label: "tắt" }]} onChange={(v) => set({ on: v === "true" })} />
      )}
      {device && device.kind === "dimmer" && cmd.on !== false && (
        <label className="inline">
          mức <input className="input num" type="number" min={0} max={100} value={typeof cmd.level === "number" ? cmd.level : ""} placeholder="giữ" onChange={(e) => set({ level: e.target.value === "" ? undefined : Number(e.target.value) })} />%
        </label>
      )}
      {device?.kind === "position" && <Select label="Vị trí" value={String(cmd.position)} options={(device.positions ?? []).map((p) => ({ value: p, label: positionLabel(p) }))} onChange={(position) => set({ position })} />}
      {device?.kind === "display" && <input className="input grow" type="text" placeholder="Chữ (tối đa 16 ký tự)" aria-label="Chữ hiện ở màn hình" maxLength={16} value={String(cmd.text ?? "")} onChange={(e) => set({ text: e.target.value })} />}
      <label className="inline">
        sau <input className="input num" type="number" min={0} max={86400} value={value.delaySeconds ?? 0} onChange={(e) => onChange({ ...value, delaySeconds: Number(e.target.value) || undefined })} /> giây
      </label>
    </>
  );
}
