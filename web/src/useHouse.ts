// Nối WebSocket /ws của server, giữ trạng thái nhà luôn mới. Mất kết nối thì tự nối lại.

import { useEffect, useReducer, useState } from "react";
import { api } from "./api.ts";
import { applyMessage, EMPTY_VIEW, mergeEvents, type HouseView } from "./houseState.ts";
import { notify } from "./notify.ts";
import type { HouseEvent, ServerMessage } from "./shared.ts";

export type Connection = "connecting" | "open" | "closed";

/** Chờ bấy nhiêu mili giây trước lần nối lại thứ n (1, 2, 4, rồi 5 giây). */
export const reconnectDelay = (attempt: number) => Math.min(5000, 1000 * 2 ** attempt);

type Action = { kind: "message"; message: ServerMessage } | { kind: "history"; events: HouseEvent[] };

function reducer(view: HouseView, action: Action): HouseView {
  if (action.kind === "history") return { ...view, events: mergeEvents(view.events, action.events) };
  return applyMessage(view, action.message);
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
      socket = new WebSocket(`${scheme}://${location.host}/ws`);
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
        if (message.type === "event" && message.event.kind === "rule-notify") {
          notify(message.event.message, message.event.severity);
        }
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
