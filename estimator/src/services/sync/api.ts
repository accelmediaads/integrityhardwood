import { useAuthStore } from '../../store/useAuthStore'
import { useEstimatesStore } from '../../store/useEstimatesStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { useSyncStore } from '../../store/useSyncStore'
import { mergeEstimates, mergeSnapshots } from './merge'
import type { CloudSnapshot } from './types'

let applyingRemote = false

export function isApplyingRemoteSnapshot(): boolean {
  return applyingRemote
}

function resolveSyncUrl(): string {
  const fromEnv = import.meta.env.VITE_SYNC_URL as string | undefined
  if (fromEnv?.trim()) return fromEnv.trim().replace(/\/$/, '')
  return '/api/sync'
}

/** Tombstones older than this are dropped; every device has synced by then. */
const TOMBSTONE_TTL_MS = 180 * 24 * 60 * 60 * 1000

function pruneTombstones(
  deleted: Record<string, number>,
): Record<string, number> {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS
  return Object.fromEntries(
    Object.entries(deleted).filter(([, at]) => at > cutoff),
  )
}

export function captureSnapshot(): CloudSnapshot {
  const { settings, settingsUpdatedAt } = useSettingsStore.getState()
  const { roles, rolesUpdatedAt } = useAuthStore.getState()
  return {
    revision: Date.now(),
    savedAt: Date.now(),
    settingsUpdatedAt,
    roles,
    rolesUpdatedAt,
    estimates: useEstimatesStore.getState().estimates,
    deletedEstimates: pruneTombstones(
      useEstimatesStore.getState().deletedEstimates ?? {},
    ),
    settings,
  }
}

export function applySnapshot(snapshot: CloudSnapshot): void {
  applyingRemote = true
  try {
    useEstimatesStore.setState({
      estimates: snapshot.estimates,
      deletedEstimates: snapshot.deletedEstimates ?? {},
    })
    useSettingsStore.setState({
      settings: snapshot.settings,
      settingsUpdatedAt:
        snapshot.settingsUpdatedAt ?? snapshot.savedAt ?? Date.now(),
    })
    if (snapshot.roles?.length) {
      const { activeRoleId } = useAuthStore.getState()
      const nextActive =
        activeRoleId && snapshot.roles.some((r) => r.id === activeRoleId)
          ? activeRoleId
          : null
      useAuthStore.setState({
        roles: snapshot.roles,
        rolesUpdatedAt: snapshot.rolesUpdatedAt ?? snapshot.savedAt ?? 0,
        activeRoleId: nextActive,
      })
    }
  } finally {
    applyingRemote = false
  }
}

async function fetchRemote(): Promise<CloudSnapshot | null> {
  const res = await fetch(resolveSyncUrl())
  if (!res.ok) {
    throw new Error(`Sync failed (${res.status}).`)
  }
  const data = (await res.json()) as CloudSnapshot | null
  return data
}

async function uploadSnapshot(snapshot: CloudSnapshot): Promise<void> {
  const res = await fetch(resolveSyncUrl(), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot),
  })
  if (!res.ok) {
    throw new Error(`Sync failed (${res.status}).`)
  }
}

export async function syncNow(): Promise<void> {
  const local = captureSnapshot()
  const remote = await fetchRemote()
  let merged = mergeSnapshots(local, remote)
  if (!merged) return

  // Re-merge with whatever is on disk now so edits made during the network
  // round-trip still win when they have a newer timestamp / syncVersion.
  const fresh = captureSnapshot()
  const remixed = mergeEstimates(
    fresh.estimates,
    merged.estimates,
    fresh.deletedEstimates,
    merged.deletedEstimates,
  )
  const freshSettingsAt = fresh.settingsUpdatedAt ?? fresh.savedAt
  const mergedSettingsAt = merged.settingsUpdatedAt ?? merged.savedAt
  const settingsSource =
    freshSettingsAt >= mergedSettingsAt ? fresh : merged
  const freshRolesAt = fresh.rolesUpdatedAt ?? 0
  const mergedRolesAt = merged.rolesUpdatedAt ?? 0
  const rolesSource =
    freshRolesAt >= mergedRolesAt ? fresh : merged

  merged = {
    ...merged,
    estimates: remixed.estimates,
    deletedEstimates: remixed.deletedEstimates,
    settings: settingsSource.settings,
    settingsUpdatedAt: settingsSource.settingsUpdatedAt ?? settingsSource.savedAt,
    roles: rolesSource.roles ?? merged.roles,
    rolesUpdatedAt: rolesSource.rolesUpdatedAt ?? merged.rolesUpdatedAt,
    savedAt: Date.now(),
  }

  applySnapshot(merged)
  await uploadSnapshot(merged)
}

/** Run a sync and update the status chip; safe to call from login. */
export async function syncNowWithStatus(): Promise<boolean> {
  const { setStatus, markSynced } = useSyncStore.getState()
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline', 'Offline — changes save on this device.')
    return false
  }
  setStatus('syncing')
  try {
    await syncNow()
    markSynced()
    return true
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Could not sync with cloud.'
    const offline =
      err instanceof TypeError ||
      message.includes('Failed to fetch') ||
      message.includes('NetworkError')
    setStatus(offline ? 'offline' : 'error', message)
    return false
  }
}

export function isSyncAvailable(): boolean {
  return typeof fetch === 'function'
}
