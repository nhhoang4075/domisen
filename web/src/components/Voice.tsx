import { useEffect, useRef, useState } from "react";
import { listen, type Recognition } from "../listen.ts";
import { setMode } from "../mode.ts";
import { modeLabel } from "../modes.ts";
import { notify } from "../notify.ts";
import { describeAction } from "../rulesText.ts";
import { parseVoice, type VoiceIntent } from "../voice.ts";
import { send } from "./DeviceCard.tsx";

type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined =
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

export const voiceSupported = (): boolean => Ctor !== undefined;

export interface VoiceState {
  listening: boolean;
  heard: string;
  interim: boolean;
  result: string | null;
  unknown: boolean;
}

const IDLE: VoiceState = { listening: false, heard: "", interim: false, result: null, unknown: false };

const RESULT_MS = 2400;

export function intentText(intent: VoiceIntent): string {
  const text = intent.kind === "mode" ? `Chế độ ${modeLabel(intent.mode)}` : describeAction({ type: "command", deviceId: intent.deviceId, command: intent.command });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function useVoice(mode: string | undefined) {
  const [state, setState] = useState<VoiceState>(IDLE);
  const session = useRef<ReturnType<typeof listen> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      session.current?.cancel();
    },
    [],
  );

  const close = () => setState(IDLE);

  const act = (candidates: string[]) => {
    for (const text of candidates) {
      const intent = parseVoice(text);
      if (!intent) continue;
      if (intent.kind === "mode") setMode(intent.mode, mode, "voice");
      else send(intent.deviceId, intent.command, "voice");
      setState({ listening: false, heard: text, interim: false, result: intentText(intent), unknown: false });
      timer.current = setTimeout(close, RESULT_MS);
      return;
    }
    setState({ listening: false, heard: candidates[0] ?? "", interim: false, result: null, unknown: true });
    timer.current = setTimeout(close, RESULT_MS + 600);
  };

  const start = () => {
    if (!Ctor) return;
    clearTimeout(timer.current);
    session.current?.cancel();
    setState({ ...IDLE, listening: true });
    session.current = listen(new Ctor(), {
      hearing: (text) => setState({ listening: true, heard: text, interim: true, result: null, unknown: false }),
      heard: act,
      silent: close,
      failed: (error) => {
        if (error === "not-allowed") notify("Trình duyệt chưa cho dùng micro. Trang phải mở bằng localhost hoặc https.", "warning");
        else notify(`Lỗi nhận giọng nói: ${error}`, "warning");
      },
    });
  };

  const stop = () => session.current?.finish();

  return { state, start, stop };
}

export function VoiceCard({ state }: { state: VoiceState }) {
  const open = state.listening || state.result !== null || state.unknown;
  if (!open) return null;
  const words = state.heard;
  const cut = words.lastIndexOf(" ");
  const label = state.result ? "Đã hiểu" : state.unknown ? "Chưa hiểu" : "Đang nghe";
  return (
    <div className="voicecard" role="status" aria-live="polite">
      <div className="vh">
        {state.listening && <i className="pulse" aria-hidden />}
        <span className="eyebrow">{label}</span>
      </div>
      <p className="vt">
        {words ? (
          <>
            “{state.interim && cut >= 0 ? words.slice(0, cut + 1) : state.interim ? "" : words}
            {state.interim && <span className="interim">{cut >= 0 ? words.slice(cut + 1) : words}</span>}”
          </>
        ) : (
          <span className="ph">Hãy nói, ví dụ “bật đèn trần”</span>
        )}
        {state.listening && <i className="caret" aria-hidden />}
      </p>
      {state.result && <span className="tag ok">{state.result}</span>}
      {state.unknown && <span className="tag warn">Thử “bật đèn trần” hoặc “chế độ đi ngủ”</span>}
    </div>
  );
}
