// Nối WebSocket /ws của server, giữ trạng thái nhà luôn mới. Mất kết nối thì tự nối lại.

import { useEffect, useReducer, useState } from "react";
import { api } from "./api.ts";
import { wsQuery } from "./auth.ts";
import { applyMessage, EMPTY_VIEW, mergeEvents, type HouseView } from "./houseState.ts";
import { notify } from "./notify.ts";
import { settlePending } from "./pending.ts";
import { trackRain } from "./rain.ts";
import type { HouseEvent, ServerMessage } from "./shared.ts";

export type Connection = "connecting" | "open" | "closed";

/** Chờ bấy nhiêu mili giây trước lần nối lại thứ n (1, 2, 4, rồi 5 giây). */
export const reconnectDelay = (attempt: number) => Math.min(5000, 1000 * 2 ** attempt);

type Action = { kind: "message"; message: ServerMessage } | { kind: "history"; events: HouseEvent[] };

function reducer(view: HouseView, action: Action): HouseView {
  if (action.kind === "history") return { ...view, events: mergeEvents(view.events, action.events) };
  return applyMessage(view, action.message);
}

/** Việc phụ khi có tin mới: gỡ lệnh đang chờ, hiện thông báo cho tin người dùng cần biết ngay. */
export function reactTo(message: ServerMessage): void {
  trackRain(message);
  if (message.type === "device") settlePending(message.deviceId);
  if (message.type !== "event") return;
  const event = message.event;
  if (event.kind === "rule-notify") notify(event.message, event.severity);
  if (event.kind === "device-error") {
    // Board từ chối lệnh, ví dụ tắt quạt hút khi đang có gas: báo lý do và thôi chờ.
    if (event.deviceId) settlePending(event.deviceId);
    notify(event.message, "warning");
  }
}

export function useHouse(): { view: HouseView; connection: Connection } {
  const [view, dispatch] = useReducer(reducer, EMPTY_VIEW);
  const [connection, setConnection] = useState<Connection>("connecting");

  useEffect(() => {
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;

    const connect = () => {
      setConnection("connecting");
      const scheme = location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${scheme}://${location.host}/ws${wsQuery()}`);
      socket.onopen = () => {
        attempt = 0;
        setConnection("open");
        api<HouseEvent[]>("/api/events?limit=100")
          .then((events) => dispatch({ kind: "history", events }))
          .catch(() => {});
      };
      socket.onmessage = (e) => {
        const message = JSON.parse(String(e.data)) as ServerMessage;
        dispatch({ kind: "message", message });
        reactTo(message);
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnection("closed");
        timer = setTimeout(connect, reconnectDelay(attempt++));
      };
    };
    connect();

    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);

  return { view, connection };
}
