import { post } from "./api.ts";
import { ask, modeConfirm } from "./confirm.ts";
import { reportError } from "./notify.ts";

export function setMode(next: string, current: string | undefined): void {
  void ask(modeConfirm(current, next)).then((ok) => {
    if (ok) post("/api/mode", { mode: next }).catch(reportError);
  });
}
