// Ba nút chọn giao diện: theo máy, sáng, tối.

import { useState } from "react";
import { Icon } from "../icons.tsx";
import { applyTheme, loadTheme, saveTheme, type Theme } from "../theme.ts";

const CHOICES: { id: Theme; label: string; icon: string }[] = [
  { id: "auto", label: "Theo máy", icon: "theme-auto" },
  { id: "light", label: "Sáng", icon: "theme-light" },
  { id: "dark", label: "Tối", icon: "sleep" },
];

export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const choose = (next: Theme) => {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  };
  return (
    <div className="segmented theme-switch" role="group" aria-label="Giao diện">
      {CHOICES.map((c) => (
        <button key={c.id} className={c.id === theme ? "active" : ""} aria-pressed={c.id === theme} aria-label={c.label} title={c.label} onClick={() => choose(c.id)}>
          <Icon name={c.icon} size={16} />
        </button>
      ))}
    </div>
  );
}
