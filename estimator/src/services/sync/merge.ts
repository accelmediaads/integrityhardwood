import type { Estimate } from '../../types/estimate'
import type { CloudSnapshot } from './types'

export interface EstimateMergeResult {
  estimates: Estimate[]
  deletedEstimates: Record<string, number>
}

/**
 * True when `candidate` should replace `current` in a last-write-wins merge.
 * Primary key is `updatedAt`; `syncVersion` breaks same-millisecond ties.
 */
export function isNewerEstimate(
  candidate: Estimate,
  current: Estimate,
): boolean {
  if (candidate.updatedAt !== current.updatedAt) {
    return candidate.updatedAt > current.updatedAt
  }
  return (candidate.syncVersion ?? 0) > (current.syncVersion ?? 0)
}

/**
 * Last-write-wins merge of estimates plus deletion tombstones. A tombstone
 * removes the estimate from both sides unless the estimate was edited *after*
 * the delete (then the newer edit wins and the tombstone is dropped).
 */
export function mergeEstimates(
  local: Estimate[],
  remote: Estimate[],
  localDeleted: Record<string, number> = {},
  remoteDeleted: Record<string, number> = {},
): EstimateMergeResult {
  const byId = new Map<string, Estimate>()
  for (const estimate of [...local, ...remote]) {
    const current = byId.get(estimate.id)
    if (!current || isNewerEstimate(estimate, current)) {
      byId.set(estimate.id, estimate)
    }
  }

  const deletedEstimates: Record<string, number> = {}
  for (const [id, at] of [
    ...Object.entries(localDeleted),
    ...Object.entries(remoteDeleted),
  ]) {
    deletedEstimates[id] = Math.max(deletedEstimates[id] ?? 0, at)
  }

  for (const [id, deletedAt] of Object.entries(deletedEstimates)) {
    const estimate = byId.get(id)
    if (!estimate) continue
    if (estimate.updatedAt > deletedAt) {
      // Edited after the delete on another device: keep the estimate.
      delete deletedEstimates[id]
    } else {
      byId.delete(id)
    }
  }

  return {
    estimates: [...byId.values()].sort((a, b) => {
      if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt
      return (b.syncVersion ?? 0) - (a.syncVersion ?? 0)
    }),
    deletedEstimates,
  }
}

function localClaimsSettingsAuthority(local: CloudSnapshot): boolean {
  return Boolean(
    local.sourceDeviceId &&
      local.settingsAuthorityId === local.sourceDeviceId,
  )
}

/**
 * True when this device is the settings master for the merge. A local claim
 * only loses if a *different* device claimed the standard role more recently
 * (the user explicitly moved the role to another device).
 */
export function localWinsSettingsAuthority(
  local: CloudSnapshot,
  remote: CloudSnapshot,
): boolean {
  if (!localClaimsSettingsAuthority(local)) return false
  const remoteClaim =
    remote.settingsAuthorityId &&
    remote.settingsAuthorityId !== local.sourceDeviceId
      ? remote.settingsAuthorityClaimedAt ?? 0
      : -1
  return (local.settingsAuthorityClaimedAt ?? 0) >= remoteClaim
}

export function mergeSnapshots(
  local: CloudSnapshot | null,
  remote: CloudSnapshot | null,
): CloudSnapshot | null {
  if (!local) return remote
  if (!remote) return local

  // Estimates always merge in both directions. Settings are different: the
  // master (standard) device publishes the entire Settings blob and every
  // other device replaces its own settings with the cloud copy on each sync.
  const localPublishesSettings = localWinsSettingsAuthority(local, remote)
  const settingsSource = localPublishesSettings ? local : remote

  const merged = mergeEstimates(
    local.estimates,
    remote.estimates,
    local.deletedEstimates,
    remote.deletedEstimates,
  )

  return {
    revision: Math.max(local.revision, remote.revision) + 1,
    savedAt: Date.now(),
    sourceDeviceId: local.sourceDeviceId,
    settingsAuthorityId: localPublishesSettings
      ? local.sourceDeviceId
      : remote.settingsAuthorityId ?? local.settingsAuthorityId,
    settingsAuthorityClaimedAt: localPublishesSettings
      ? local.settingsAuthorityClaimedAt
      : remote.settingsAuthorityId
        ? remote.settingsAuthorityClaimedAt
        : local.settingsAuthorityClaimedAt,
    settingsUpdatedAt:
      settingsSource.settingsUpdatedAt ?? settingsSource.savedAt,
    estimates: merged.estimates,
    deletedEstimates: merged.deletedEstimates,
    settings: settingsSource.settings,
  }
}
