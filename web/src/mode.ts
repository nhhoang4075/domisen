// Đổi chế độ (POST /api/mode), có hỏi lại khi việc đó mở cửa hoặc tắt chống trộm.

import { post } from "./api.ts";
import { ask, modeConfirm } from "./confirm.ts";
import { reportError } from "./notify.ts";

export function setMode(next: string, current: string | undefined): void {
  if (!ask(modeConfirm(current, next))) return;
  post("/api/mode", { mode: next }).catch(reportError);
}
