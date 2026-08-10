import type { Estimate } from '../../types/estimate'
import type { Settings } from '../../types/settings'
import type { ShopRole } from '../auth'

/** Full shop snapshot stored in Netlify Blobs and used for backup. */
export type CloudSnapshot = {
  revision: number
  savedAt: number
  estimates: Estimate[]
  deletedEstimates?: Record<string, number>
  settings: Settings
  settingsUpdatedAt?: number
  roles?: ShopRole[]
  rolesUpdatedAt?: number
}
