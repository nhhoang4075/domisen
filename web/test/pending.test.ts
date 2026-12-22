import { describe, expect, test } from "bun:test";
import { ACK_TIMEOUT_MS, feedbackOf, OUTCOME_MS, PendingBook, settlePending, startPending } from "../src/pending.ts";

describe("commands pending at the board", () => {
  test("a timely answer is not marked late", () => {
    const book = new PendingBook();
    book.start("living/fan", 0);
    expect(book.status("living/fan")).toBe("waiting");
    expect(book.settle("living/fan")).toBe(true);
    expect(book.status("living/fan")).toBeUndefined();
    expect(book.expire(ACK_TIMEOUT_MS * 2)).toEqual([]);
  });

  test("late is reported once, a late answer still clears it", () => {
    const book = new PendingBook();
    book.start("living/fan", 0);
    book.start("entrance/door", 3000);
    expect(book.expire(ACK_TIMEOUT_MS - 1)).toEqual([]);
    expect(book.expire(ACK_TIMEOUT_MS)).toEqual(["living/fan"]);
    expect(book.status("living/fan")).toBe("late");
    expect(book.status("entrance/door")).toBe("waiting");
    expect(book.expire(ACK_TIMEOUT_MS + 3000)).toEqual(["entrance/door"]);
    expect(book.expire(ACK_TIMEOUT_MS * 10)).toEqual([]);
    expect(book.settle("living/fan")).toBe(true);
    expect(book.status("living/fan")).toBeUndefined();
  });

  test("sending again restarts the timer", () => {
    const book = new PendingBook();
    book.start("living/fan", 0);
    book.expire(ACK_TIMEOUT_MS);
    book.start("living/fan", 10_000);
    expect(book.status("living/fan")).toBe("waiting");
    expect(book.expire(10_000 + ACK_TIMEOUT_MS - 1)).toEqual([]);
  });

  test("clearing a device with nothing pending does nothing", () => {
    expect(new PendingBook().settle("living/fan")).toBe(false);
  });
});

describe("command feedback", () => {
  test("waiting, then done or failed, then nothing", async () => {
    startPending("house/alarm", () => {});
    expect(feedbackOf("house/alarm")).toBe("wait");
    settlePending("house/alarm");
    expect(feedbackOf("house/alarm")).toBe("done");
    startPending("house/alarm", () => {});
    settlePending("house/alarm", "failed");
    expect(feedbackOf("house/alarm")).toBe("fail");
    await Bun.sleep(OUTCOME_MS + 50);
    expect(feedbackOf("house/alarm")).toBeUndefined();
  });

  test("a state with nothing pending gives no feedback", () => {
    settlePending("bedroom/night-light");
    expect(feedbackOf("bedroom/night-light")).toBeUndefined();
  });
});
