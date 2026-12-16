// Form hẹn giờ gọn: giờ, thiết bị, việc. Tạo một luật người dùng (xem schedule.ts).

import { useState, type FormEvent } from "react";
import { post } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import { isTime, SCHEDULABLE, scheduleChoices, scheduleRule } from "../schedule.ts";

export function ScheduleForm({ onSaved }: { onSaved: () => void }) {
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
    } catch (err) {
      reportError(err);
    }
  };

  return (
    <form className="schedule-form" onSubmit={submit} title="Hẹn đúng phút đang chạy thì từ ngày mai mới chạy.">
      <strong>Hẹn giờ</strong>
      <span className="muted">Mỗi ngày lúc</span>
      <input type="time" value={time} required aria-label="Giờ" onChange={(e) => setTime(e.target.value)} />
      <select
        value={choiceIndex}
        aria-label="Việc cần làm"
        onChange={(e) => setChoiceIndex(Number(e.target.value))}
      >
        {choices.map((c, i) => (
          <option key={c.label} value={i}>
            {c.label}
          </option>
        ))}
      </select>
      <select
        value={deviceId}
        aria-label="Thiết bị"
        onChange={(e) => {
          setDeviceId(e.target.value);
          setChoiceIndex(0);
        }}
      >
        {SCHEDULABLE.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
      {dimmer && choiceIndex === 0 && (
        <label className="schedule-level">
          mức
          <input type="number" min={1} max={100} value={level} aria-label="Mức sáng hoặc tốc độ, phần trăm" onChange={(e) => setLevel(Math.max(1, Math.min(100, Number(e.target.value) || 100)))} />%
        </label>
      )}
      <button type="submit" className="primary">
        Hẹn giờ
      </button>
    </form>
  );
}
