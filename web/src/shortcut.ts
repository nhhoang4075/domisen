import { post } from "./api.ts";
import { ask } from "./confirm.ts";
import { isModeId, modeLabel, modeSentence, type ModeId } from "./modes.ts";
import { reportError } from "./notify.ts";

export function modeFromSearch(search: string): ModeId | null {
  const value = new URLSearchParams(search).get("mode");
  return isModeId(value) ? value : null;
}

export function runShortcut(): void {
  const mode = modeFromSearch(location.search);
  if (!new URLSearchParams(location.search).has("mode")) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (!mode) return;
  void ask(`Chuyển sang ${modeLabel(mode)}? ${modeSentence(mode)}`).then((ok) => {
    if (ok) post("/api/mode", { mode }).catch(reportError);
  });
}
