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
  private readonly blocked = new Set<string>();
  private readonly connections = new Map<string, number>();

  constructor(private readonly deps: SessionsDeps) {}

  async load(): Promise<void> {
    for (const session of await this.deps.store.listSessions()) this.all.set(session.id, session);
  }

  async signIn(deviceKey: unknown, userAgent: string | null, ip: string): Promise<{ session: Session; isNew: boolean } | undefined> {
    const key = typeof deviceKey === "string" && DEVICE_KEY.test(deviceKey) ? deviceKey : randomUUID();
    const keyHash = createHash("sha256").update(key).digest("hex");
    const now = this.deps.clock.now().toISOString();
    const known = [...this.all.values()].find((s) => s.keyHash === keyHash && !this.blocked.has(s.id));
    const session: Session = known
      ? { ...known, ip, lastSeenAt: now }
      : { id: randomUUID(), name: this.freeName(deviceName(userAgent)), ip, keyHash, createdAt: now, lastSeenAt: now };
    this.remember(session);
    await this.deps.store.saveSession(session);
    if (!this.get(session.id)) {
      await this.deps.store.removeSession(session.id);
      return undefined;
    }
    return { session, isNew: !known };
  }

  get(id: string): Session | undefined {
    return this.blocked.has(id) ? undefined : this.all.get(id);
  }

  touch(id: string, ip: string): void {
    const session = this.get(id);
    if (!session) return;
    const now = this.deps.clock.now();
    const next = { ...session, ip, lastSeenAt: now.toISOString() };
    this.all.set(id, next);
    if (ip === session.ip && now.getTime() - (this.savedAt.get(id) ?? 0) < SEEN_SAVE_MS) return;
    this.update(next).catch((e) => this.deps.log.error("Could not save the session", e));
  }

  connect(id: string): void {
    this.connections.set(id, (this.connections.get(id) ?? 0) + 1);
  }

  disconnect(id: string): void {
    const left = (this.connections.get(id) ?? 0) - 1;
    if (left > 0) {
      this.connections.set(id, left);
      return;
    }
    this.connections.delete(id);
    const session = this.get(id);
    if (session) this.touch(id, session.ip);
  }

  online(id: string): boolean {
    return this.connections.has(id);
  }

  list(): Session[] {
    return [...this.all.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  async rename(id: string, name: string): Promise<Session | undefined> {
    const session = this.get(id);
    if (!session || session.name === name) return session;
    const next = { ...session, name };
    await this.update(next);
    return next;
  }

  async revoke(id: string): Promise<Session | undefined> {
    const session = this.all.get(id);
    if (!session) return undefined;
    this.blocked.add(id);
    for (const listener of this.revoked) listener(id);
    await this.deps.store.removeSession(id);
    this.all.delete(id);
    this.savedAt.delete(id);
    this.blocked.delete(id);
    return session;
  }

  async revokeOthers(keep: string | null): Promise<boolean> {
    const others = [...this.all.keys()].filter((id) => id !== keep);
    let complete = true;
    for (const result of await Promise.allSettled(others.map((id) => this.revoke(id)))) {
      if (result.status === "fulfilled") continue;
      complete = false;
      this.deps.log.error("Could not remove a session", result.reason);
    }
    return complete;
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

  private remember(session: Session): void {
    this.all.set(session.id, session);
    this.savedAt.set(session.id, this.deps.clock.now().getTime());
  }

  private async update(session: Session): Promise<void> {
    this.remember(session);
    await this.deps.store.updateSession(session);
  }
}
