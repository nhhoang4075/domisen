// Đổi chế độ (POST /api/mode), có hỏi lại khi việc đó mở cửa hoặc tắt chống trộm.

import { post } from "./api.ts";
import { ask, modeConfirm, modeConfirmLabel } from "./confirm.ts";
import { reportError } from "./notify.ts";

export function setMode(next: string, current: string | undefined): void {
  void ask(modeConfirm(current, next), modeConfirmLabel(current, next)).then((ok) => {
    if (ok) post("/api/mode", { mode: next }).catch(reportError);
  });
}
