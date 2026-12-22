export interface Session {
  id: string;
  name: string;
  ip: string;
  keyHash: string;
  createdAt: string;
  lastSeenAt: string;
}

export type SessionView = Omit<Session, "keyHash"> & { current: boolean; online: boolean };

export interface Actor {
  name: string;
  ip: string;
  sessionId: string | null;
  via?: "voice";
}

export const SESSION_NAME_MAX = 40;

export const actorLabel = (actor: Actor): string => (actor.via === "voice" ? `${actor.name} (giọng nói)` : actor.name);

export function deviceName(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const system = [
    [/iPhone/, "iPhone"],
    [/iPad/, "iPad"],
    [/Android/, "Android"],
    [/Macintosh/, "Mac"],
    [/Windows/, "Windows"],
    [/Linux/, "Linux"],
  ].find(([pattern]) => (pattern as RegExp).test(ua))?.[1] as string | undefined;
  const browser = [
    [/Edg(e|A|iOS)?\//, "Edge"],
    [/OPR\//, "Opera"],
    [/SamsungBrowser\//, "Samsung"],
    [/(Firefox|FxiOS)\//, "Firefox"],
    [/(Chrome|CriOS)\//, "Chrome"],
    [/Safari\//, "Safari"],
  ].find(([pattern]) => (pattern as RegExp).test(ua))?.[1] as string | undefined;
  if (!system) return "Thiết bị lạ";
  return browser ? `${system}, ${browser}` : system;
}
