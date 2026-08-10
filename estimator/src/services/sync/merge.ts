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

function stamp(value: number | undefined, fallback: number): number {
  return value ?? fallback
}

/**
 * Merge local + remote shop snapshots. Estimates merge field-wise (LWW).
 * Settings and roles each win as a whole blob by their updated timestamps.
 */
export function mergeSnapshots(
  local: CloudSnapshot | null,
  remote: CloudSnapshot | null,
): CloudSnapshot | null {
  if (!local) return remote
  if (!remote) return local

  const merged = mergeEstimates(
    local.estimates,
    remote.estimates,
    local.deletedEstimates,
    remote.deletedEstimates,
  )

  const localSettingsAt = stamp(local.settingsUpdatedAt, local.savedAt)
  const remoteSettingsAt = stamp(remote.settingsUpdatedAt, remote.savedAt)
  const settingsSource =
    localSettingsAt >= remoteSettingsAt ? local : remote

  const localRolesAt = stamp(local.rolesUpdatedAt, 0)
  const remoteRolesAt = stamp(remote.rolesUpdatedAt, 0)
  const rolesSource =
    localRolesAt === 0 && remoteRolesAt === 0
      ? local.roles?.length
        ? local
        : remote
      : localRolesAt >= remoteRolesAt
        ? local
        : remote

  return {
    revision: Math.max(local.revision, remote.revision) + 1,
    savedAt: Date.now(),
    estimates: merged.estimates,
    deletedEstimates: merged.deletedEstimates,
    settings: settingsSource.settings,
    settingsUpdatedAt: stamp(
      settingsSource.settingsUpdatedAt,
      settingsSource.savedAt,
    ),
    roles: rolesSource.roles ?? local.roles ?? remote.roles,
    rolesUpdatedAt: stamp(
      rolesSource.rolesUpdatedAt,
      Math.max(localRolesAt, remoteRolesAt),
    ),
  }
}
