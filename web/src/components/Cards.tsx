// Quản lý thẻ từ được mở cửa (GET/POST/DELETE /api/cards). Thẻ lạ vừa quẹt có thể thêm bằng một nút.

import { useEffect, useState } from "react";
import { ask } from "../confirm.ts";
import { api, del, post } from "../api.ts";
import type { LastCard } from "../houseState.ts";
import { notify, reportError } from "../notify.ts";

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
    void ask(`Xóa thẻ "${card.name}"? Thẻ này sẽ không mở cửa được nữa.`, "Xóa thẻ").then((ok) => {
      if (ok) del(`/api/cards/${card.uid}`).then(load).catch(reportError);
    });
  };
  const unknown = data?.lastUnknown;

  return (
    <section className="card">
      <h2>Thẻ từ mở cửa</h2>
      <p className="muted">Quẹt thẻ đúng ở cửa thì nhà chuyển sang "Về nhà".</p>
      {unknown && (
        <div className="notice">
          Thẻ lạ <code>{unknown.uid}</code> quẹt lúc {new Date(unknown.at).toLocaleTimeString("vi-VN")}.
          <button onClick={() => setUid(unknown.uid)}>Dùng UID này</button>
        </div>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>Tên</th>
            <th>UID</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data?.cards.map((c) => (
            <tr key={c.uid}>
              <td>{c.name}</td>
              <td>
                <code>{c.uid}</code>
              </td>
              <td>
                <button className="danger-btn" onClick={() => remove(c)}>
                  Xóa
                </button>
              </td>
            </tr>
          ))}
          {data?.cards.length === 0 && (
            <tr>
              <td colSpan={3} className="muted">
                Chưa có thẻ nào.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          add(uid.trim(), name.trim());
        }}
      >
        <input type="text" placeholder="UID, ví dụ A3F2197C" value={uid} onChange={(e) => setUid(e.target.value)} />
        <input type="text" placeholder="Tên, ví dụ Thẻ của Hoàng" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!uid.trim() || !name.trim()}>
          Thêm thẻ
        </button>
      </form>
    </section>
  );
}

/** Nút giả lập rò gas cho buổi demo (POST /api/demo/gas): bật còi và quạt hút như khi có gas thật. */
export function GasDemoPanel({ active }: { active: boolean }) {
  return (
    <section className="card">
      <h2>Demo</h2>
      <p className="muted">Giả lập rò gas để trình diễn khi không có bật lửa gas: server bật cảnh báo, còi và quạt hút.</p>
      <div className="row">
        <button className={active ? "" : "primary"} onClick={() => post("/api/demo/gas", { on: !active }).catch(reportError)}>
          {active ? "Dừng giả lập rò gas" : "Giả lập rò gas"}
        </button>
      </div>
    </section>
  );
}
