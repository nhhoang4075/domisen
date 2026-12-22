import { SCHEDULABLE, scheduleChoices, type ScheduleDraft } from "../schedule.ts";
import { NumberInput, Select } from "../ui.tsx";

export function ScheduleFields({ value, onChange }: { value: ScheduleDraft; onChange: (draft: ScheduleDraft) => void }) {
  const dimmer = SCHEDULABLE.find((d) => d.id === value.deviceId)?.kind === "dimmer";
  const choices = scheduleChoices(value.deviceId, value.level);
  return (
    <>
      <div className="blk">
        <p className="sub">Chạy mỗi ngày một lần. Hẹn đúng phút đang chạy thì từ ngày mai mới chạy.</p>
      </div>
      <div className="blk">
        <label className="field">
          Mỗi ngày lúc
          <input className="input time" type="time" value={value.time} required onChange={(e) => onChange({ ...value, time: e.target.value })} />
        </label>
      </div>
      <div className="blk">
        <p className="eyebrow">Thì</p>
        <div className="cond">
          <Select label="Thiết bị" value={value.deviceId} options={SCHEDULABLE.map((d) => ({ value: d.id, label: d.label }))} onChange={(deviceId) => onChange({ ...value, deviceId, choiceIndex: 0 })} />
          <Select label="Việc cần làm" value={String(value.choiceIndex)} options={choices.map((c, i) => ({ value: String(i), label: c.label }))} onChange={(i) => onChange({ ...value, choiceIndex: Number(i) })} />
          {dimmer && value.choiceIndex === 0 && (
            <label className="inline">
              mức
              <NumberInput className="input num" min={1} max={100} value={value.level} aria-label="Mức sáng hoặc tốc độ, phần trăm" onValue={(n) => n !== undefined && onChange({ ...value, level: n })} />%
            </label>
          )}
        </div>
      </div>
    </>
  );
}
