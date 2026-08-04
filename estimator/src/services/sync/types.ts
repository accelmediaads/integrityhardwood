import type { Estimate } from '../../types/estimate'
import type { Settings } from '../../types/settings'

export interface CloudSnapshot {
  revision: number
  savedAt: number
  /** Device that produced this snapshot. Added for settings ownership. */
  sourceDeviceId?: string
  /** Device allowed to publish the canonical Settings blob. */
  settingsAuthorityId?: string
  /**
   * When the authority device was designated as the settings standard.
   * Resolves competing claims: the most recent explicit choice wins.
   */
  settingsAuthorityClaimedAt?: number
  /**
   * When settings were last edited on a device. Used so a device that only
   * opens the app cannot overwrite worksheet categories / catalog.
   */
  settingsUpdatedAt?: number
  estimates: Estimate[]
  /**
   * Deletion markers (estimate id → deleted-at ms). Without these a merge
   * would resurrect deleted jobs from the other side's copy.
   */
  deletedEstimates?: Record<string, number>
  settings: Settings
}
