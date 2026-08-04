import { useSyncStore } from '../../store/useSyncStore'

/** Version of the currently running app (from package.json at build time). */
export const APP_VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

/** When this bundle was built (epoch ms). */
export const APP_BUILD_TIME =
  typeof __APP_BUILD_TIME__ === 'number' ? __APP_BUILD_TIME__ : 0

/**
 * The APK is packaged a few seconds after the web bundle, so its file mtime is
 * always slightly newer than APP_BUILD_TIME. Only treat the server as newer
 * when it's ahead by more than this margin to avoid a false "update available"
 * right after installing.
 */
const BUILD_SKEW_MS = 2 * 60 * 1000

/**
 * True when running inside the Capacitor Android app. Browser/PWA installs
 * (iPhone home-screen app, desktop) update themselves via the service worker,
 * so the APK update flow only applies to the native app.
 */
export function isNativeApp(): boolean {
  return 'Capacitor' in window
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  updateAvailable: boolean
  /** False when the sync server has no APK in releases/ yet. */
  apkAvailable: boolean
  apkUrl: string
}

function serverBaseUrl(): string {
  const base = useSyncStore.getState().syncBaseUrl.trim().replace(/\/$/, '')
  return base
}

export async function checkForUpdate(): Promise<UpdateInfo> {
  const base = serverBaseUrl()
  if (!base) {
    throw new Error('Set the Cloud site URL first (above), then check again.')
  }

  const res = await fetch(`${base}/api/version`, { cache: 'no-store' })
  if (!res.ok) {
    throw new Error(`Update check failed (${res.status}).`)
  }

  const data = (await res.json()) as {
    version?: string
    buildTime?: number
    apkAvailable?: boolean
    apkUrl?: string
  }

  const apkPath = data.apkUrl ?? '/download/hw-estimator.apk'
  const apkUrl = apkPath.startsWith('http') ? apkPath : `${base}${apkPath}`
  const serverBuild = Number(data.buildTime ?? 0)
  const apkAvailable = Boolean(data.apkAvailable) && serverBuild > 0
  const updateAvailable =
    apkAvailable && serverBuild - APP_BUILD_TIME > BUILD_SKEW_MS

  return {
    currentVersion: APP_VERSION,
    latestVersion: data.version ?? 'unknown',
    updateAvailable,
    apkAvailable,
    apkUrl,
  }
}

/**
 * Hand the APK URL to the system browser so Android downloads it; tapping the
 * finished download launches the installer (reinstalls in place, keeping data).
 * The APK is served from a different origin than the app, so Capacitor routes
 * the external link to the device browser rather than navigating the WebView.
 * An anchor click is the most compatible way to trigger that hand-off.
 */
export function downloadUpdate(apkUrl: string): void {
  const link = document.createElement('a')
  link.href = apkUrl
  link.target = '_blank'
  link.rel = 'noreferrer'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
