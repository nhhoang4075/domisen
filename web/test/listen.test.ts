import { describe, expect, test } from "bun:test";
import { listen, NO_SPEECH_MS, PAUSE_MS, type Recognition } from "../src/listen.ts";

function setup() {
  let pending: { run: () => void; ms: number } | undefined;
  const log: unknown[] = [];
  const r: Recognition & { aborted: number; say(text: string, isFinal?: boolean): void } = {
    lang: "",
    interimResults: false,
    continuous: true,
    maxAlternatives: 1,
    onresult: null,
    onerror: null,
    onend: null,
    aborted: 0,
    start() {},
    abort() {
      this.aborted++;
      this.onerror?.({ error: "aborted" });
      this.onend?.();
    },
    say(text, isFinal = false) {
      this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal })] });
    },
  };
  const session = listen(
    r,
    {
      hearing: (text) => log.push(["hearing", text]),
      heard: (candidates) => log.push(["heard", candidates]),
      silent: () => log.push(["silent"]),
      failed: (error) => log.push(["failed", error]),
    },
    { set: (run, ms) => (pending = { run, ms }), clear: () => (pending = undefined) },
  );
  const elapse = () => pending?.run();
  return { r, session, log, elapse, waiting: () => pending?.ms };
}

describe("listen", () => {
  test("a pause ends the sentence when the result is never marked final", () => {
    const { r, log, elapse, waiting } = setup();
    r.say("Bật đèn");
    r.say("Bật đèn trần");
    expect(waiting()).toBe(PAUSE_MS);
    elapse();
    expect(log).toEqual([["hearing", "Bật đèn"], ["hearing", "Bật đèn trần"], ["heard", ["Bật đèn trần"]]]);
    expect(r.aborted).toBe(1);
  });

  test("the same words repeated do not restart the pause", () => {
    const { r, log } = setup();
    r.say("Mở cửa");
    r.say("Mở cửa");
    expect(log).toEqual([["hearing", "Mở cửa"]]);
  });

  test("a final result acts at once, and only once", () => {
    const { r, log } = setup();
    r.say("Tắt đèn trần", true);
    r.onend?.();
    expect(log).toEqual([["heard", ["Tắt đèn trần"]]]);
  });

  test("stopping acts on what was heard", () => {
    const { r, session, log } = setup();
    r.say("Mở cửa");
    session.finish();
    expect(log.at(-1)).toEqual(["heard", ["Mở cửa"]]);
  });

  test("nothing said closes after a while", () => {
    const { log, elapse, waiting } = setup();
    expect(waiting()).toBe(NO_SPEECH_MS);
    elapse();
    expect(log).toEqual([["silent"]]);
  });

  test("cancel drops what was heard", () => {
    const { r, session, log } = setup();
    r.say("Mở cửa");
    session.cancel();
    expect(log).toEqual([["hearing", "Mở cửa"]]);
  });

  test("a refused microphone is reported", () => {
    const { r, log } = setup();
    r.onerror?.({ error: "not-allowed" });
    expect(log).toEqual([["failed", "not-allowed"]]);
  });
});
