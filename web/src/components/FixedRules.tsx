// Các luật tự động có sẵn của server (GET/PUT /api/settings/rules): bật tắt bằng công tắc, chỉnh ngưỡng bằng nút thanh trượt.
// An toàn gas do bo mạch tự lo nên chỉ hiện để biết, không tắt được.

import { useEffect, useState } from "react";
import { api, put } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import type { FixedRuleSettings } from "../../../server/src/core/ruleSettings.ts";
import { IconButton, Panel, Row, Switch, Tag } from "../ui.tsx";

type RuleKey = keyof FixedRuleSettings;

interface Field {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step?: number;
}

const RULES: { key: RuleKey; name: string; fields: Field[] }[] = [
  { key: "autoLight", name: "Tối thì bật đèn trần, sáng thì tắt", fields: [{ key: "level", label: "Độ sáng", unit: "%", min: 1, max: 100 }] },
  {
    key: "autoFan",
    name: "Nóng thì bật quạt",
    fields: [
      { key: "onAtOrAbove", label: "Bật khi từ", unit: "°C", min: 0, max: 60, step: 0.5 },
      { key: "offBelow", label: "Tắt khi dưới", unit: "°C", min: 0, max: 60, step: 0.5 },
      { key: "level", label: "Tốc độ", unit: "%", min: 1, max: 100 },
    ],
  },
  { key: "autoClothesline", name: "Mưa thì thu giàn phơi", fields: [] },
];

export function FixedRules() {
  const [settings, setSettings] = useState<FixedRuleSettings | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [open, setOpen] = useState<RuleKey | null>(null);
  const [draft, setDraft] = useState<Record<string, number>>({});

  useEffect(() => {
    api<FixedRuleSettings>("/api/settings/rules")
      .then(setSettings)
      .catch((e: Error) => setError(e.message));
  }, []);

  const save = (patch: Partial<Record<RuleKey, Record<string, unknown>>>, message?: string) =>
    put<FixedRuleSettings>("/api/settings/rules", patch)
      .then((s) => (setSettings(s), message && notify(message)))
      .catch(reportError);

  const toggleEdit = (key: RuleKey) => {
    if (open === key) {
      // Nút dấu tick: lưu ngưỡng vừa sửa rồi gấp lại.
      void save({ [key]: draft }, "Đã lưu").then(() => setOpen(null));
      return;
    }
    setDraft({ ...(settings![key] as unknown as Record<string, number>) });
    setOpen(key);
  };

  return (
    <Panel title="Có sẵn">
      {error && <p className="danger">{error}</p>}
      {!settings && !error && <p className="sub">Đang tải...</p>}
      {settings && (
        <div className="fixedlist">
          {RULES.map((rule) => (
            <div key={rule.key} className="dev">
              <Row name={rule.name}>
                {rule.fields.length > 0 && (
                  <IconButton icon={open === rule.key ? "check" : "sliders"} label={open === rule.key ? "Xong" : "Chỉnh"} on={open === rule.key} aria-expanded={open === rule.key} onClick={() => toggleEdit(rule.key)} />
                )}
                <Switch on={settings[rule.key].enabled} label={rule.name} onChange={(enabled) => save({ [rule.key]: { enabled } })} />
              </Row>
              {open === rule.key && (
                <div className="fixed-edit">
                  {rule.fields.map((f) => (
                    <label key={f.key} className="field">
                      {f.label}
                      <span className="unit">
                        <input
                          className="input num"
                          type="number"
                          min={f.min}
                          max={f.max}
                          step={f.step ?? 1}
                          value={draft[f.key] ?? ""}
                          onChange={(e) => e.target.value !== "" && setDraft({ ...draft, [f.key]: Number(e.target.value) })}
                        />
                        <span className="mono">{f.unit}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
          <Row name="An toàn gas" sub="Do bo mạch tự xử lý">
            <Tag tone="ok">Luôn bật</Tag>
          </Row>
        </div>
      )}
    </Panel>
  );
}
