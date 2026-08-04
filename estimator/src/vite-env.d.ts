/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** App version from package.json, injected at build time. */
declare const __APP_VERSION__: string
/** Epoch ms when the web bundle was built, injected at build time. */
declare const __APP_BUILD_TIME__: number

interface ImportMetaEnv {
  readonly VITE_OWNER_PASSWORD?: string
  readonly VITE_EMPLOYEE_PASSWORD?: string
  readonly VITE_SYNC_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
