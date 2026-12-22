// Quản lý thẻ từ được mở cửa (GET/POST/DELETE /api/cards). Thẻ lạ vừa quẹt có thể thêm bằng một nút.

import { useEffect, useState } from "react";
import { ask } from "../confirm.ts";
import { api, del, post } from "../api.ts";
import type { LastCard } from "../houseState.ts";
import { notify, reportError } from "../notify.ts";
import { IconButton, Panel, Row, Switch } from "../ui.tsx";

interface CardRow {
  uid: string;
  name: string;
  createdAt: string;
}

interface CardsResponse {
  cards: CardRow[];
  lastUnknown: { uid: string; at: string } | null;
}

export function CardsPanel({ lastCard }: { lastCard: LastCard | null }) {
  const [data, setData] = useState<CardsResponse | undefined>();
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const load = () => api<CardsResponse>("/api/cards").then(setData).catch(reportError);
  useEffect(() => {
    load();
  }, [lastCard?.at]);

  const add = (cardUid: string, cardName: string) =>
    post("/api/cards", { uid: cardUid, name: cardName })
      .then(() => (notify(`Đã thêm thẻ ${cardName}`), setUid(""), setName(""), load()))
      .catch(reportError);
  const remove = (card: CardRow) => {
    void ask(`Xoá thẻ "${card.name}"? Thẻ này sẽ không mở cửa được nữa.`).then((ok) => {
      if (ok) del(`/api/cards/${card.uid}`).then(load).catch(reportError);
    });
  };
  const unknown = data?.lastUnknown && !data.cards.some((c) => c.uid === data.lastUnknown?.uid) ? data.lastUnknown : null;

  return (
    <Panel title="Thẻ từ mở cửa">
      {unknown && (
        <div className="row">
          <span className="n">
            Thẻ lạ vừa quẹt
            <small className="mono">{unknown.uid}</small>
          </span>
          <button type="button" className="btn sm ghost" onClick={() => setUid(unknown.uid)}>
            Dùng mã này
          </button>
        </div>
      )}
      <div className="cardlist">
        {data?.cards.map((c) => (
          <Row key={c.uid} icon="card" name={c.name} sub={<span className="mono">{c.uid}</span>}>
            <IconButton icon="trash" label={`Xoá ${c.name}`} onClick={() => remove(c)} />
          </Row>
        ))}
        {data?.cards.length === 0 && <p className="sub empty">Chưa có thẻ nào.</p>}
      </div>
      <form
        className="cond addcard"
        onSubmit={(e) => {
          e.preventDefault();
          add(uid.trim(), name.trim());
        }}
      >
        <input className="input" type="text" placeholder="Mã thẻ (UID)" aria-label="Mã thẻ" value={uid} onChange={(e) => setUid(e.target.value)} />
        <input className="input" type="text" placeholder="Tên thẻ" aria-label="Tên thẻ" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <button className="btn soft" disabled={!uid.trim() || !name.trim()}>
          Thêm
        </button>
      </form>
    </Panel>
  );
}

/** Công tắc giả lập rò gas cho buổi trình diễn (POST /api/demo/gas): bật còi và quạt hút như khi có gas thật. */
export function ExperimentPanel({ active }: { active: boolean }) {
  return (
    <Panel title="Thử nghiệm">
      <Row className="noline" name="Giả lập rò gas" sub="Bật còi và quạt hút để trình diễn">
        <Switch on={active} label="Giả lập rò gas" onChange={(on) => post("/api/demo/gas", { on }).catch(reportError)} />
      </Row>
    </Panel>
  );
}
