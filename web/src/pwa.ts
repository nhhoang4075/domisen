export interface PwaEnv {
  secure: boolean;
  hasServiceWorker: boolean;
}

export function canRegisterServiceWorker(env: PwaEnv): boolean {
  return env.secure && env.hasServiceWorker;
}

export function registerServiceWorker(): void {
  const env = { secure: globalThis.isSecureContext === true, hasServiceWorker: "serviceWorker" in navigator };
  if (!canRegisterServiceWorker(env)) return;
  navigator.serviceWorker.register("/sw.js").catch((e: unknown) => {
    console.warn("Service worker registration failed:", e);
  });
}
