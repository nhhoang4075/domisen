// Điều khiển bằng giọng nói: Web Speech API của trình duyệt (Chrome, Edge; tiếng Việt vi-VN), không có AI.
// Chữ nghe được hiện dần trên thẻ nổi; chỉ khi nói xong (kết quả chốt) mới được hiểu bằng parseVoice (src/voice.ts) và chạy.
// Trình duyệt không hỗ trợ thì ẩn nút. Chrome và Edge gửi âm thanh lên máy chủ của Google, Microsoft để nhận chữ.

import { useEffect, useRef, useState } from "react";
import { setMode } from "../mode.ts";
import { modeLabel } from "../modes.ts";
import { notify } from "../notify.ts";
import { describeAction } from "../rulesText.ts";
import { parseVoice, type VoiceIntent } from "../voice.ts";
import { send } from "./DeviceCard.tsx";

interface Alternative {
  transcript: string;
}

// Kiểu tối thiểu: TypeScript chưa có sẵn kiểu cho SpeechRecognition.
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<Alternative> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined =
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

export const voiceSupported = (): boolean => Ctor !== undefined;

export interface VoiceState {
  listening: boolean;
  /** Chữ nghe được tới lúc này. */
  heard: string;
  /** Còn đang nói (chưa chốt): từ cuối có thể còn đổi. */
  interim: boolean;
  /** Việc đã chạy theo câu vừa nói, ví dụ "Đèn trần: bật". */
  result: string | null;
  /** Nghe xong mà không hiểu. */
  unknown: boolean;
}

const IDLE: VoiceState = { listening: false, heard: "", interim: false, result: null, unknown: false };

/** Hiện kết quả bấy nhiêu mili giây rồi đóng thẻ. */
const RESULT_MS = 2400;

/** Câu mô tả việc vừa chạy, viết hoa chữ đầu. */
export function intentText(intent: VoiceIntent): string {
  const text = intent.kind === "mode" ? `Chế độ ${modeLabel(intent.mode)}` : describeAction({ type: "command", deviceId: intent.deviceId, command: intent.command });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function useVoice(mode: string | undefined) {
  const [state, setState] = useState<VoiceState>(IDLE);
  const rec = useRef<Recognition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      rec.current?.abort();
    },
    [],
  );

  const close = () => setState(IDLE);

  const start = () => {
    if (!Ctor) return;
    clearTimeout(timer.current);
    const r = new Ctor();
    r.lang = "vi-VN";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 3;
    let handled = false;
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      if (!last) return;
      const text = Array.from(e.results, (res) => res[0]?.transcript ?? "").join(" ").trim();
      if (!last.isFinal) {
        setState({ listening: true, heard: text, interim: true, result: null, unknown: false });
        return;
      }
      // Chốt rồi mới hiểu và chạy lệnh, để một câu nói dở không bật nhầm thiết bị.
      handled = true;
      const alternatives = Array.from(last, (a) => a.transcript);
      for (const alt of alternatives) {
        const intent = parseVoice(alt);
        if (!intent) continue;
        if (intent.kind === "mode") setMode(intent.mode, mode);
        else send(intent.deviceId, intent.command);
        setState({ listening: false, heard: alt, interim: false, result: intentText(intent), unknown: false });
        timer.current = setTimeout(close, RESULT_MS);
        return;
      }
      setState({ listening: false, heard: alternatives[0] ?? text, interim: false, result: null, unknown: true });
      timer.current = setTimeout(close, RESULT_MS + 600);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed") notify("Trình duyệt chưa cho dùng micro. Trang phải mở bằng localhost hoặc https.", "warning");
      else if (e.error !== "no-speech" && e.error !== "aborted") notify(`Lỗi nhận giọng nói: ${e.error}`, "warning");
    };
    r.onend = () => {
      if (!handled) close();
    };
    rec.current = r;
    setState({ ...IDLE, listening: true });
    r.start();
  };

  const stop = () => {
    rec.current?.abort();
    clearTimeout(timer.current);
    close();
  };

  return { state, start, stop };
}

/** Thẻ nổi trên mặt bằng: đang nghe, chữ hiện dần, rồi kết quả. */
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
