import { registerSW } from 'virtual:pwa-register'

/** True when running inside the Capacitor Android app (which has its own updater). */
function isNativeApp(): boolean {
  return 'Capacitor' in window
}

/**
 * Register the offline service worker for browser/PWA installs (iPhone Safari
 * home-screen app, desktop browser). Skipped in the Android app — it ships its
 * assets inside the APK — and on insecure origins where SWs are unavailable
 * (e.g. the LAN server over plain HTTP).
 */
export function setupPwa(): void {
  if (isNativeApp()) return
  if (!('serviceWorker' in navigator)) return
  registerSW({ immediate: true })
}
