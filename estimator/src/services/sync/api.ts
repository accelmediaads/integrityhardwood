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

  const base = useSyncStore.getState().syncBaseUrl.trim().replace(/\/$/, '')
  if (base) return `${base}/api/sync`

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
  const { deviceId, settingsSyncRole, settingsRoleClaimedAt } =
    useSyncStore.getState()
  const isStandard = settingsSyncRole === 'standard'
  return {
    revision: Date.now(),
    savedAt: Date.now(),
    sourceDeviceId: deviceId,
    settingsAuthorityId: isStandard ? deviceId : undefined,
    settingsAuthorityClaimedAt: isStandard ? settingsRoleClaimedAt : undefined,
    settingsUpdatedAt,
    estimates: useEstimatesStore.getState().estimates,
    deletedEstimates: pruneTombstones(
      useEstimatesStore.getState().deletedEstimates ?? {},
    ),
    settings,
  }
}

export function applySnapshot(snapshot: CloudSnapshot): void {
  applyingRemote = true
  useEstimatesStore.setState({
    estimates: snapshot.estimates,
    deletedEstimates: snapshot.deletedEstimates ?? {},
  })
  useSettingsStore.setState({
    settings: snapshot.settings,
    settingsUpdatedAt:
      snapshot.settingsUpdatedAt ?? snapshot.savedAt ?? Date.now(),
  })
  applyingRemote = false
}

async function fetchRemote(token: string): Promise<CloudSnapshot | null> {
  const res = await fetch(resolveSyncUrl(), {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401) {
    throw new Error('Invalid sync code.')
  }
  if (!res.ok) {
    throw new Error(`Sync failed (${res.status}).`)
  }
  const data = (await res.json()) as CloudSnapshot | null
  return data
}

async function uploadSnapshot(token: string, snapshot: CloudSnapshot): Promise<void> {
  const res = await fetch(resolveSyncUrl(), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(snapshot),
  })
  if (res.status === 401) {
    throw new Error('Invalid sync code.')
  }
  if (!res.ok) {
    throw new Error(`Sync failed (${res.status}).`)
  }
}

export async function syncNow(token: string): Promise<void> {
  const local = captureSnapshot()
  const remote = await fetchRemote(token)
  // The first device to initialize an empty cloud becomes the initial
  // settings standard. A user can explicitly move that role later.
  const initializedLocal =
    remote == null
      ? {
          ...local,
          settingsAuthorityId: local.sourceDeviceId,
          settingsAuthorityClaimedAt:
            local.settingsAuthorityClaimedAt ?? Date.now(),
        }
      : local
  let merged = mergeSnapshots(initializedLocal, remote)
  if (!merged) return
  if (remote == null) {
    useSyncStore.getState().setSettingsSyncRole('standard')
  } else if (
    useSyncStore.getState().settingsSyncRole === 'standard' &&
    merged.settingsAuthorityId !== local.sourceDeviceId
  ) {
    // Another device claimed the standard role more recently: this device
    // steps down and follows the cloud settings like every other device.
    useSyncStore.getState().setSettingsSyncRole('jobs-only')
  }

  // Re-merge with whatever is on disk now so edits made during the network
  // round-trip still win when they have a newer timestamp / syncVersion.
  const fresh = captureSnapshot()
  const remixed = mergeEstimates(
    fresh.estimates,
    merged.estimates,
    fresh.deletedEstimates,
    merged.deletedEstimates,
  )
  merged = {
    ...merged,
    estimates: remixed.estimates,
    deletedEstimates: remixed.deletedEstimates,
    savedAt: Date.now(),
  }

  applySnapshot(merged)
  await uploadSnapshot(token, merged)
}

export async function pullAndMerge(token: string): Promise<CloudSnapshot | null> {
  const local = captureSnapshot()
  const remote = await fetchRemote(token)
  let merged = mergeSnapshots(local, remote)
  if (!merged) return null
  const fresh = captureSnapshot()
  const remixed = mergeEstimates(
    fresh.estimates,
    merged.estimates,
    fresh.deletedEstimates,
    merged.deletedEstimates,
  )
  merged = {
    ...merged,
    estimates: remixed.estimates,
    deletedEstimates: remixed.deletedEstimates,
    savedAt: Date.now(),
  }
  applySnapshot(merged)
  return merged
}

export async function pushSnapshot(token: string): Promise<void> {
  // Never blindly replace the cloud blob: even an explicit push must preserve
  // jobs created on other devices and the cloud-standard Settings rules.
  await syncNow(token)
}

export function isSyncAvailable(): boolean {
  return typeof fetch === 'function'
}
