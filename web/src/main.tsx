import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./Root.tsx";
import { applyFont, loadFont } from "./font.ts";
import { applyMotion, loadMotion } from "./motion.ts";
import { registerServiceWorker } from "./pwa.ts";
import { applyTheme, loadTheme } from "./theme.ts";
import { keepBarsInPlace } from "./viewport.ts";

applyTheme(loadTheme());
applyFont(loadFont());
applyMotion(loadMotion());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

registerServiceWorker();
keepBarsInPlace();
