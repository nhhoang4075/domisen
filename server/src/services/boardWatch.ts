// Canh board: im lặng quá lâu (có thể treo dù broker chưa báo offline) hoặc mất kết nối quá lâu.
// Board gửi uptime 5 giây một lần (docs/mqtt-topics.md), nên im lặng 30 giây là đã lỡ khoảng 6 tin.
// Cảnh báo ghi ở docs/server.md, mục "Cảnh báo".

import { BOARDS } from "../core/devices.ts";
import type { Clock, Logger, Timers } from "../core/ports.ts";
import type { Domisen } from "./domisen.ts";

/** Board đang online mà im lặng quá bấy nhiêu giây thì báo. */
export const SILENT_AFTER_SECONDS = 30;
/** Board offline quá bấy nhiêu giây thì nâng cảnh báo lên mức nguy hiểm. */
export const DOWN_AFTER_SECONDS = 5 * 60;
/** Bao lâu xét một lần. */
export const WATCH_TICK_SECONDS = 10;

export interface BoardWatchDeps {
  domisen: Domisen;
  clock: Clock;
  timers: Timers;
  log: Logger;
}

export class BoardWatch {
  private cancel: (() => void) | undefined;
  /** Board đã ghi nhật ký "mất kết nối lâu", để mỗi lần mất chỉ ghi một dòng. */
  private readonly loggedDown = new Set<string>();

  constructor(private readonly deps: BoardWatchDeps) {}

  start(): void {
    this.schedule();
  }

  stop(): void {
    this.cancel?.();
    this.cancel = undefined;
  }

  /** Xét mọi board một lượt. Public để test gọi thẳng, không cần đợi đồng hồ. */
  async check(): Promise<void> {
    const { domisen, clock } = this.deps;
    const now = clock.now().getTime();
    for (const board of BOARDS) {
      const node = domisen.house.node(board);
      const silentId = `node-silent:${board}`;

      if (node.status === "online" && node.lastSeen) {
        const quiet = Math.floor((now - Date.parse(node.lastSeen)) / 1000);
        domisen.setAlert(
          silentId,
          quiet > SILENT_AFTER_SECONDS
            ? { severity: "warning", message: `Board ${board} im lặng ${quiet} giây, có thể đã treo. Thử bấm nút reset trên board.` }
            : null,
        );
      } else {
        domisen.setAlert(silentId, null);
      }

      if (node.status === "offline") {
        const down = Math.floor((now - Date.parse(node.at)) / 1000);
        if (down > DOWN_AFTER_SECONDS) {
          const minutes = Math.floor(DOWN_AFTER_SECONDS / 60);
          domisen.setAlert(`node:${board}`, { severity: "alarm", message: `Board ${board} mất kết nối hơn ${minutes} phút. Kiểm tra nguồn và WiFi của board.` });
          if (!this.loggedDown.has(board)) {
            this.loggedDown.add(board);
            await domisen.record({
              kind: "node",
              severity: "alarm",
              message: `Board ${board} mất kết nối hơn ${minutes} phút`,
              data: { board, status: "offline", downSeconds: down },
            });
          }
        }
      } else {
        this.loggedDown.delete(board);
      }
    }
  }

  private schedule(): void {
    this.cancel = this.deps.timers.after(WATCH_TICK_SECONDS * 1000, () => {
      this.check()
        .catch((e) => this.deps.log.error("Lỗi khi canh board", e))
        .finally(() => this.schedule());
    });
  }
}
