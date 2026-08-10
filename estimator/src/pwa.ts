import { registerSW } from 'virtual:pwa-register'

/**
 * Register the offline service worker for browser / PWA installs.
 * Skipped on insecure origins where service workers are unavailable.
 */
export function setupPwa(): void {
  if (!('serviceWorker' in navigator)) return
  registerSW({ immediate: true })
}
