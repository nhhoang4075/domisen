// Chọn giao diện: nút xoay vòng ở thanh trên, bộ ba nút trong Cài đặt. Cả hai dùng chung một trạng thái (theme.ts).

import { useSyncExternalStore } from "react";
import { Icon } from "../icons.tsx";
import { chooseTheme, currentTheme, nextTheme, subscribeTheme, type Theme } from "../theme.ts";
import { notify } from "../notify.ts";
import { Seg } from "../ui.tsx";

export const THEME_LABELS: Record<Theme, string> = { auto: "Tự động", light: "Sáng", dark: "Tối" };
const ICONS: Record<Theme, string> = { auto: "theme-auto", light: "sun", dark: "moon" };

export const useTheme = (): Theme => useSyncExternalStore(subscribeTheme, currentTheme, () => "auto");

/** Nút ở thanh trên: bấm để đổi Tự động, Sáng, Tối lần lượt. Biểu tượng cho biết đang ở kiểu nào. */
export function ThemeButton() {
  const theme = useTheme();
  const label = `Giao diện: ${THEME_LABELS[theme]}. Bấm để đổi`;
  return (
    <button
      type="button"
      className="iconbtn"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = nextTheme(theme);
        chooseTheme(next);
        notify(`Giao diện: ${THEME_LABELS[next]}`);
      }}
    >
      <Icon name={ICONS[theme]} size={18} />
    </button>
  );
}

/** Bộ ba nút trong Cài đặt. */
export function ThemeSwitch() {
  const theme = useTheme();
  return <Seg value={theme} label="Giao diện" options={(Object.keys(THEME_LABELS) as Theme[]).map((id) => ({ id, label: THEME_LABELS[id] }))} onChange={chooseTheme} />;
}
