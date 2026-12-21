// Thanh nổi dưới mặt bằng: bốn chế độ một chạm và nút giọng nói (docs/server.md, mục "Chế độ").
// Rê chuột vào một chế độ thì hiện danh sách việc nó làm; trên cảm ứng thì hiện sau khi bấm.

import { Icon } from "../icons.tsx";
import { setMode } from "../mode.ts";
import { MODE_BUTTONS, modeSentence } from "../modes.ts";
import { notify } from "../notify.ts";
import { tipProps } from "../tip.tsx";
import { useVoice, VoiceCard, voiceSupported } from "./Voice.tsx";

const hasHover = () => typeof matchMedia === "function" && matchMedia("(hover: hover)").matches;

export function ModeDock({ mode }: { mode: string }) {
  const voice = useVoice(mode);
  const listening = voice.state.listening;
  return (
    <>
      <VoiceCard state={voice.state} />
      <div className="dock" role="group" aria-label="Chế độ nhà">
        {MODE_BUTTONS.map((m) => (
          <button
            key={m.id}
            type="button"
            className="mode"
            aria-pressed={m.id === mode}
            aria-description={m.info.join(". ")}
            onClick={() => {
              setMode(m.id, mode);
              if (!hasHover() && m.id !== mode) notify(`Chế độ ${m.label}: ${modeSentence(m.id)}`);
            }}
            {...tipProps(
              () => (
                <>
                  <b>{m.label}</b>
                  <ul>
                    {m.info.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </>
              ),
              true,
            )}
          >
            <Icon name={m.id} size={18} />
            <span>{m.label}</span>
          </button>
        ))}
        {voiceSupported() && (
          <>
            <i className="sep" />
            <button type="button" className={`mode mic ${listening ? "listen" : ""}`} aria-pressed={listening} aria-label="Giọng nói" onClick={() => (listening ? voice.stop() : voice.start())}>
              <Icon name="mic" size={18} />
              <span>{listening ? "Dừng" : "Giọng nói"}</span>
            </button>
          </>
        )}
      </div>
    </>
  );
}
