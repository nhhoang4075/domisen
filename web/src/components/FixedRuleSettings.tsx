// Bật tắt và chỉnh ngưỡng các luật tự động cố định của server (GET/PUT /api/settings/rules).

import { useEffect, useState } from "react";
import { api, put } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import type { FixedRuleSettings } from "../../../server/src/core/ruleSettings.ts";

export function FixedRuleSettingsPanel() {
  const [saved, setSaved] = useState<FixedRuleSettings | undefined>();
  const [draft, setDraft] = useState<FixedRuleSettings | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    api<FixedRuleSettings>("/api/settings/rules")
      .then((s) => (setSaved(s), setDraft(s)))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="danger">{error}</p>;
  if (!draft || !saved) return <p className="muted">Đang tải...</p>;

  const set = <R extends keyof FixedRuleSettings>(rule: R, patch: Partial<FixedRuleSettings[R]>) =>
    setDraft({ ...draft, [rule]: { ...draft[rule], ...patch } });
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const save = () =>
    put<FixedRuleSettings>("/api/settings/rules", draft)
      .then((s) => (setSaved(s), setDraft(s), notify("Đã lưu cài đặt luật")))
      .catch(reportError);

  return (
    <section className="card">
      <h2>Luật tự động có sẵn</h2>
      <p className="muted">Các luật tiện nghi chạy trên server. An toàn gas do board tự lo, không tắt được ở đây.</p>
      <div className="rule-settings">
        <fieldset>
          <legend>
            <Check value={draft.autoLight.enabled} onChange={(enabled) => set("autoLight", { enabled })} />
            Trời tối và có người thì bật đèn trần
          </legend>
          <NumberField label="Độ sáng (%)" value={draft.autoLight.level} min={1} max={100} onChange={(level) => set("autoLight", { level })} />
          <NumberField label="Tắt sau khi hết người (phút)" value={draft.autoLight.offAfterMinutes} min={1} max={120} onChange={(offAfterMinutes) => set("autoLight", { offAfterMinutes })} />
        </fieldset>
        <fieldset>
          <legend>
            <Check value={draft.autoFan.enabled} onChange={(enabled) => set("autoFan", { enabled })} />
            Nóng thì bật quạt phòng khách
          </legend>
          <NumberField label="Bật khi từ (°C)" value={draft.autoFan.onAtOrAbove} min={0} max={60} step={0.5} onChange={(onAtOrAbove) => set("autoFan", { onAtOrAbove })} />
          <NumberField label="Tắt khi dưới (°C)" value={draft.autoFan.offBelow} min={0} max={60} step={0.5} onChange={(offBelow) => set("autoFan", { offBelow })} />
          <NumberField label="Tốc độ (%)" value={draft.autoFan.level} min={1} max={100} onChange={(level) => set("autoFan", { level })} />
        </fieldset>
        <fieldset>
          <legend>
            <Check value={draft.autoCurtain.enabled} onChange={(enabled) => set("autoCurtain", { enabled })} />
            Trời tối thì đóng rèm
          </legend>
        </fieldset>
        <fieldset>
          <legend>
            <Check value={draft.autoClothesline.enabled} onChange={(enabled) => set("autoClothesline", { enabled })} />
            Trời mưa thì thu giàn phơi
          </legend>
        </fieldset>
      </div>
      <div className="row">
        <button className="primary" disabled={!changed} onClick={save}>
          Lưu
        </button>
        <button disabled={!changed} onClick={() => setDraft(saved)}>
          Bỏ thay đổi
        </button>
      </div>
    </section>
  );
}

function Check({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />;
}

function NumberField(props: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      <input
        type="number"
        value={props.value}
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        onChange={(e) => e.target.value !== "" && props.onChange(Number(e.target.value))}
      />
    </label>
  );
}
