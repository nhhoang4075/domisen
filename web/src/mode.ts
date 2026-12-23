import { post, viaQuery, type Via } from "./api.ts";
import { ask, modeConfirm } from "./confirm.ts";
import { reportError } from "./notify.ts";

export function setMode(next: string, current: string | undefined, via?: Via): Promise<boolean> {
  return ask(modeConfirm(current, next)).then((ok) => {
    if (ok) post(`/api/mode${viaQuery(via)}`, { mode: next }).catch(reportError);
    return ok;
  });
}
