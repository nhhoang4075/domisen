import { createHash, randomUUID } from "node:crypto";
import type { Clock, Logger, Store } from "../core/ports.ts";
import { deviceName, type Session } from "../core/sessions.ts";

export const SEEN_SAVE_MS = 60_000;

const DEVICE_KEY = /^[0-9a-f]{32}$/;

export interface SessionsDeps {
  store: Store;
  clock: Clock;
  log: Logger;
}

export class Sessions {
  private readonly all = new Map<string, Session>();
  private readonly savedAt = new Map<string, number>();
  private readonly revoked = new Set<(id: string) => void>();

  constructor(private readonly deps: SessionsDeps) {}

  async load(): Promise<void> {
    for (const session of await this.deps.store.listSessions()) this.all.set(session.id, session);
  }

  async signIn(deviceKey: unknown, userAgent: string | null, ip: string): Promise<{ session: Session; isNew: boolean }> {
    const key = typeof deviceKey === "string" && DEVICE_KEY.test(deviceKey) ? deviceKey : randomUUID();
    const keyHash = createHash("sha256").update(key).digest("hex");
    const now = this.deps.clock.now().toISOString();
    const known = [...this.all.values()].find((s) => s.keyHash === keyHash);
    const session: Session = known
      ? { ...known, ip, lastSeenAt: now }
      : { id: randomUUID(), name: this.freeName(deviceName(userAgent)), ip, keyHash, createdAt: now, lastSeenAt: now };
    await this.save(session);
    return { session, isNew: !known };
  }

  get(id: string): Session | undefined {
    return this.all.get(id);
  }

  touch(id: string, ip: string): void {
    const session = this.all.get(id);
    if (!session) return;
    const now = this.deps.clock.now();
    const next = { ...session, ip, lastSeenAt: now.toISOString() };
    this.all.set(id, next);
    if (ip === session.ip && now.getTime() - (this.savedAt.get(id) ?? 0) < SEEN_SAVE_MS) return;
    this.save(next).catch((e) => this.deps.log.error("Could not save the session", e));
  }

  list(): Session[] {
    return [...this.all.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  async rename(id: string, name: string): Promise<Session | undefined> {
    const session = this.all.get(id);
    if (!session) return undefined;
    const next = { ...session, name };
    await this.save(next);
    return next;
  }

  async revoke(id: string): Promise<Session | undefined> {
    const session = this.all.get(id);
    if (!session) return undefined;
    this.all.delete(id);
    this.savedAt.delete(id);
    await this.deps.store.removeSession(id);
    for (const listener of this.revoked) listener(id);
    return session;
  }

  onRevoked(listener: (id: string) => void): void {
    this.revoked.add(listener);
  }

  private freeName(base: string): string {
    const taken = new Set([...this.all.values()].map((s) => s.name));
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    return name;
  }

  private async save(session: Session): Promise<void> {
    this.all.set(session.id, session);
    this.savedAt.set(session.id, this.deps.clock.now().getTime());
    await this.deps.store.saveSession(session);
  }
}
