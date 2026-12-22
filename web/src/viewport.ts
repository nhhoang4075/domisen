export const SETTLE_MS = 300;

const NO_KEYBOARD = new Set(["button", "checkbox", "radio", "range", "submit", "reset", "file", "color"]);

export function opensKeyboard(el: { tagName?: string; type?: string } | null): boolean {
  if (el?.tagName === "TEXTAREA") return true;
  return el?.tagName === "INPUT" && !NO_KEYBOARD.has(el.type ?? "text");
}

export function keyboardHealer(isTyping: () => boolean, nudge: () => void, wait = SETTLE_MS) {
  let typed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    focused(el: Parameters<typeof opensKeyboard>[0]): void {
      if (opensKeyboard(el)) typed = true;
    },
    changed(): void {
      if (!typed) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (isTyping()) return;
        typed = false;
        nudge();
      }, wait);
    },
  };
}

export function keepBarsInPlace(): void {
  const healer = keyboardHealer(
    () => opensKeyboard(document.activeElement as HTMLInputElement | null),
    () => {
      scrollBy({ top: 1, behavior: "instant" });
      scrollBy({ top: -1, behavior: "instant" });
    },
  );
  addEventListener("focusin", (e) => healer.focused(e.target as HTMLInputElement));
  addEventListener("focusout", () => healer.changed());
  visualViewport?.addEventListener("resize", () => healer.changed());
}
