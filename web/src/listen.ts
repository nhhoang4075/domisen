interface Alternative {
  transcript: string;
}

export interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<Alternative> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

export interface ListenHandlers {
  hearing(text: string): void;
  heard(candidates: string[]): void;
  silent(): void;
  failed(error: string): void;
}

export interface Timers {
  set(run: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

export const PAUSE_MS = 1500;
export const NO_SPEECH_MS = 8000;

const realTimers: Timers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export function listen(r: Recognition, handlers: ListenHandlers, timers: Timers = realTimers) {
  let candidates: string[] = [];
  let last = "";
  let closed = false;
  let timer: unknown;

  const close = () => {
    closed = true;
    timers.clear(timer);
    r.abort();
  };
  const finish = () => {
    if (closed) return;
    close();
    if (candidates.length > 0) handlers.heard(candidates);
    else handlers.silent();
  };
  const wait = (ms: number) => {
    timers.clear(timer);
    timer = timers.set(finish, ms);
  };

  r.lang = "vi-VN";
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 3;
  r.onresult = (e) => {
    const latest = e.results[e.results.length - 1];
    if (closed || !latest) return;
    const text = Array.from(e.results, (res) => res[0]?.transcript ?? "").join(" ").trim();
    if (!text) return;
    candidates = [...new Set([text, ...Array.from(latest, (a) => a.transcript.trim())])].filter(Boolean);
    if (latest.isFinal) return finish();
    if (text === last) return;
    last = text;
    handlers.hearing(text);
    wait(PAUSE_MS);
  };
  r.onerror = (e) => {
    if (!closed && e.error !== "no-speech" && e.error !== "aborted") handlers.failed(e.error);
  };
  r.onend = finish;
  r.start();
  wait(NO_SPEECH_MS);

  return {
    finish,
    cancel: () => {
      if (!closed) close();
    },
  };
}
