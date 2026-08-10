/** App version from package.json, injected at build time. */
export const APP_VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

/** Short label for the header, e.g. "Estimator v 1.0". */
export function appVersionLabel(): string {
  const parts = APP_VERSION.split('.')
  const major = parts[0] ?? '0'
  const minor = parts[1] ?? '0'
  return `Estimator v ${major}.${minor}`
}
