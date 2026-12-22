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
    void ask(`Đăng xuất thiết bị "${session.name}"? Thiết bị đó phải nhập PIN mới vào lại được.`).then((ok) => {
      if (ok) del(`/api/sessions/${session.id}`).then(load).catch(reportError);
    });
  };

  return (
    <Panel title="Thiết bị đang đăng nhập">
      <div className="cardlist">
        {!data && <Row name="Đang tải..." sub={"\u00a0"} />}
        {data?.sessions.map((s) =>
          editing?.id === s.id ? (
            <form
              key={s.id}
              className="row renamerow"
              onSubmit={(e) => {
                e.preventDefault();
                rename();
              }}
            >
              <input className="input" aria-label="Tên thiết bị" value={editing.name} maxLength={40} autoFocus onChange={(e) => setEditing({ id: s.id, name: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setEditing(undefined)} />
              <button type="button" className="btn ghost" onClick={() => setEditing(undefined)}>
                Huỷ
              </button>
              <button className="btn soft" disabled={!editing.name.trim()}>
                Lưu
              </button>
            </form>
          ) : (
            <Row key={s.id} name={s.name} sub={`${s.current ? "Thiết bị này" : seenLabel(s.lastSeenAt, s.online)}, IP ${s.ip}`}>
              <IconButton icon="pencil" label={`Đổi tên ${s.name}`} onClick={() => setEditing({ id: s.id, name: s.name })} />
              {!s.current && <IconButton icon="x" label={`Đăng xuất ${s.name}`} onClick={() => signOut(s)} />}
            </Row>
          ),
        )}
      </div>
    </Panel>
  );
}
