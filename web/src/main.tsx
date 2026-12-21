import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./Root.tsx";
import { applyFont, loadFont } from "./font.ts";
import { registerServiceWorker } from "./pwa.ts";
import { applyTheme, loadTheme } from "./theme.ts";

// Đặt trước khi vẽ để không chớp màu hay đổi kiểu chữ.
applyTheme(loadTheme());
applyFont(loadFont());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

registerServiceWorker();
