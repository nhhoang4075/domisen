// Đăng ký service worker để cài dashboard lên điện thoại như một app (PWA).
// Trình duyệt chỉ cho dùng service worker khi trang mở bằng https hoặc localhost (secure context).
// Mở bằng http://<IP>:3000 thì bỏ qua, trang vẫn chạy bình thường.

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
  // Đường dẫn cố định /sw.js để service worker quản lý cả trang (scope "/").
  navigator.serviceWorker.register("/sw.js").catch((e: unknown) => {
    console.warn("Không đăng ký được service worker:", e);
  });
}
