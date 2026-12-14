// Dựng server với bản giả để test.

import { FakeBroker, FakeClock, MemoryStore, SilentLogger } from "../src/adapters/memory.ts";
import { Domisen } from "../src/services/domisen.ts";

export function setup() {
  const broker = new FakeBroker();
  const store = new MemoryStore();
  const clock = new FakeClock();
  const log = new SilentLogger();
  const domisen = new Domisen({ broker, store, clock, log });
  domisen.start();
  return { broker, store, clock, log, domisen };
}

/** Đợi các promise đang chờ (Domisen xử lý tin bất đồng bộ). */
export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
