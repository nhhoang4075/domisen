import type { Alert, DeviceSnapshot, HouseEvent, NodeSnapshot, ServerMessage } from "./shared.ts";

export const MAX_EVENTS = 200;

export interface LastCard {
  uid: string;
  known: boolean;
  name: string | null;
  at: string;
}

export interface HouseView {
  devices: Record<string, DeviceSnapshot>;
  nodes: Record<string, NodeSnapshot>;
  alerts: Alert[];
  mode: string;
  events: HouseEvent[];
  lastCard: LastCard | null;
}

export const EMPTY_VIEW: HouseView = { devices: {}, nodes: {}, alerts: [], mode: "home", events: [], lastCard: null };

export function applyMessage(view: HouseView, message: ServerMessage): HouseView {
  switch (message.type) {
    case "snapshot":
      return { ...view, devices: message.devices, nodes: message.nodes, alerts: message.alerts, mode: message.mode };
    case "device":
      return { ...view, devices: { ...view.devices, [message.deviceId]: { state: message.state, at: message.at } } };
    case "node":
      return { ...view, nodes: { ...view.nodes, [message.board]: message.node } };
    case "alerts":
      return { ...view, alerts: message.alerts };
    case "mode":
      return { ...view, mode: message.mode };
    case "event":
      return { ...view, events: mergeEvents(view.events, [message.event]) };
    case "card":
      return { ...view, lastCard: { uid: message.uid, known: message.known, name: message.name, at: message.at } };
  }
}

export function mergeEvents(current: HouseEvent[], incoming: HouseEvent[]): HouseEvent[] {
  const byId = new Map<number, HouseEvent>();
  for (const e of [...current, ...incoming]) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => b.id - a.id).slice(0, MAX_EVENTS);
}

export function boardOnline(view: HouseView, board: string): boolean {
  return view.nodes[board]?.status === "online";
}
