import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./Root.tsx";
import { registerServiceWorker } from "./pwa.ts";
import { applyTheme, loadTheme } from "./theme.ts";

// Đặt trước khi vẽ để không chớp màu.
applyTheme(loadTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

registerServiceWorker();
