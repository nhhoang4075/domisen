import { useEffect, useState } from "react";
import { api, del, put } from "../api.ts";
import { useCached } from "../cache.ts";
import { ask } from "../confirm.ts";
import { reportError } from "../notify.ts";
import { seenLabel } from "../sessions.ts";
import type { SessionView } from "../shared.ts";
import { IconButton, Panel, Row } from "../ui.tsx";

interface Sessions {
  sessions: SessionView[];
}

export function DevicesPanel() {
  const [data, setData] = useCached<Sessions>("sessions");
  const [editing, setEditing] = useState<{ id: string; name: string } | undefined>();
  const load = () => api<Sessions>("/api/sessions").then(setData).catch(reportError);
  useEffect(() => {
    load();
  }, []);

  const rename = () => {
    if (!editing?.name.trim()) return;
    put(`/api/sessions/${editing.id}`, { name: editing.name.trim() })
      .then(() => (setEditing(undefined), load()))
      .catch(reportError);
  };
  const signOut = (session: SessionView) => {
    void ask(`Đăng xuất máy "${session.name}"? Máy đó phải nhập PIN mới vào lại được.`).then((ok) => {
      if (ok) del(`/api/sessions/${session.id}`).then(load).catch(reportError);
    });
  };

  return (
    <Panel title="Máy đang đăng nhập">
      <div className="cardlist">
        {!data && <Row name="Đang tải..." sub={"\u00a0"} />}
        {data?.sessions.map((s) => {
          const open = editing?.id === s.id;
          return (
            <Row
              key={s.id}
              name={open ? <input className="input rename" aria-label="Tên máy" value={editing.name} maxLength={40} autoFocus onChange={(e) => setEditing({ id: s.id, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && rename()} /> : s.name}
              sub={[s.current ? "Máy này" : undefined, seenLabel(s.lastSeenAt), `IP ${s.ip}`].filter(Boolean).join(", ")}
            >
              <IconButton icon={open ? "check" : "sliders"} label={open ? "Lưu tên" : `Đổi tên ${s.name}`} on={open} onClick={() => (open ? rename() : setEditing({ id: s.id, name: s.name }))} />
              {!s.current && <IconButton icon="x" label={`Đăng xuất ${s.name}`} onClick={() => signOut(s)} />}
            </Row>
          );
        })}
      </div>
    </Panel>
  );
}
