// Hộp thoại hẹn giờ gọn: giờ, thiết bị, việc. Tạo một luật người dùng (xem schedule.ts).

import { useState, type FormEvent } from "react";
import { post } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import { isTime, SCHEDULABLE, scheduleChoices, scheduleRule } from "../schedule.ts";
import { Modal, Select } from "../ui.tsx";

export function ScheduleDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [time, setTime] = useState("22:00");
  const [deviceId, setDeviceId] = useState(SCHEDULABLE[0]!.id);
  const [level, setLevel] = useState(100);
  const [choiceIndex, setChoiceIndex] = useState(0);
  const dimmer = SCHEDULABLE.find((d) => d.id === deviceId)?.kind === "dimmer";
  const choices = scheduleChoices(deviceId, level);
  const choice = choices[Math.min(choiceIndex, choices.length - 1)]!;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isTime(time)) return;
    try {
      const rule = scheduleRule(time, deviceId, choice);
      await post("/api/rules", rule);
      notify(`Đã hẹn giờ: ${rule.name.replace("Hẹn giờ ", "")}`);
      onSaved();
      onClose();
    } catch (err) {
      reportError(err);
    }
  };

  return (
    <Modal title="Hẹn giờ" onClose={onClose} small>
      <form onSubmit={submit}>
        <div className="head">
          <h2>Hẹn giờ</h2>
        </div>
        <p className="sub">Chạy mỗi ngày một lần. Hẹn đúng phút đang chạy thì từ ngày mai mới chạy.</p>
        <div className="blk">
          <label className="field">
            Mỗi ngày lúc
            <input className="input time" type="time" value={time} required onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <div className="blk">
          <p className="eyebrow">Thì</p>
          <div className="cond">
            <Select
              label="Thiết bị"
              value={deviceId}
              options={SCHEDULABLE.map((d) => ({ value: d.id, label: d.label }))}
              onChange={(id) => {
                setDeviceId(id);
                setChoiceIndex(0);
              }}
            />
            <Select label="Việc cần làm" value={String(Math.min(choiceIndex, choices.length - 1))} options={choices.map((c, i) => ({ value: String(i), label: c.label }))} onChange={(i) => setChoiceIndex(Number(i))} />
            {dimmer && choiceIndex === 0 && (
              <label className="inline">
                mức
                <input className="input num" type="number" min={1} max={100} value={level} aria-label="Mức sáng hoặc tốc độ, phần trăm" onChange={(e) => setLevel(Math.max(1, Math.min(100, Number(e.target.value) || 100)))} />%
              </label>
            )}
          </div>
        </div>
        <div className="foot">
          <button type="button" className="btn ghost" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn ink">Hẹn giờ</button>
        </div>
      </form>
    </Modal>
  );
}
