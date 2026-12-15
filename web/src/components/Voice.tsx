// Nút điều khiển bằng giọng nói, dùng Web Speech API của trình duyệt (Chrome, Edge; tiếng Việt vi-VN).
// Trình duyệt không hỗ trợ thì ẩn nút. Câu nghe được được hiểu bằng parseVoice (src/voice.ts).

import { useRef, useState } from "react";
import { post } from "../api.ts";
import { notify, reportError } from "../notify.ts";
import { parseVoice } from "../voice.ts";
import { send } from "./DeviceCard.tsx";

// Kiểu tối thiểu: TypeScript chưa có sẵn kiểu cho SpeechRecognition.
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => Recognition;

const Ctor: RecognitionCtor | undefined =
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

export function VoiceButton() {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const rec = useRef<Recognition | null>(null);
  if (!Ctor) return null;

  const start = () => {
    const r = new Ctor();
    r.lang = "vi-VN";
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      const alternatives = Array.from(e.results[0] ?? [], (a) => a.transcript);
      setHeard(alternatives[0] ?? "");
      for (const text of alternatives) {
        const intent = parseVoice(text);
        if (!intent) continue;
        if (intent.kind === "mode") post("/api/mode", { mode: intent.mode }).catch(reportError);
        else send(intent.deviceId, intent.command);
        notify(`Nghe: "${text}"`);
        return;
      }
      notify(`Chưa hiểu "${alternatives[0] ?? ""}". Thử "bật đèn trần" hoặc "chế độ đi ngủ".`, "warning");
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed") notify("Trình duyệt chưa cho dùng micro. Trang phải mở bằng localhost hoặc https.", "warning");
      else if (e.error !== "no-speech" && e.error !== "aborted") notify(`Lỗi nhận giọng nói: ${e.error}`, "warning");
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  return (
    <span className="voice">
      <button className={listening ? "primary" : ""} onClick={() => (listening ? rec.current?.stop() : start())} aria-pressed={listening}>
        {listening ? "Đang nghe..." : "🎤 Ra lệnh bằng giọng nói"}
      </button>
      {heard && <span className="muted">"{heard}"</span>}
    </span>
  );
}
