import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline'
export type SettingsSyncRole = 'standard' | 'jobs-only'

function createDeviceId(): string {
  return `device-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

interface SyncState {
  /** Shared secret (8+ chars). Same code on every device. */
  syncToken: string
  /**
   * Cloud site origin for phone/tablet APKs, e.g. https://your-site.netlify.app
   * Leave blank on the Netlify website (uses same-origin /api/sync).
   */
  syncBaseUrl: string
  lastSyncedAt: number | null
  status: SyncStatus
  errorMessage: string
  /** Stable identity used to identify the settings-standard device. */
  deviceId: string
  /**
   * The standard device publishes Settings. Jobs-only devices pull Settings
   * from the cloud while still merging estimates in both directions.
   */
  settingsSyncRole: SettingsSyncRole
  /**
   * When this device was made the standard. If another device claims the role
   * later, its newer claim wins and this device is demoted on its next sync.
   */
  settingsRoleClaimedAt: number
  setSyncToken: (token: string) => void
  setSyncBaseUrl: (url: string) => void
  setSettingsSyncRole: (role: SettingsSyncRole) => void
  setStatus: (status: SyncStatus, errorMessage?: string) => void
  markSynced: () => void
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      syncToken: '',
      syncBaseUrl: '',
      lastSyncedAt: null,
      status: 'idle',
      errorMessage: '',
      deviceId: createDeviceId(),
      settingsSyncRole: 'jobs-only',
      settingsRoleClaimedAt: 0,
      setSyncToken: (syncToken) => set({ syncToken, errorMessage: '' }),
      setSyncBaseUrl: (syncBaseUrl) =>
        set({
          syncBaseUrl: syncBaseUrl.trim().replace(/\/$/, ''),
          errorMessage: '',
        }),
      setSettingsSyncRole: (settingsSyncRole) =>
        set({
          settingsSyncRole,
          settingsRoleClaimedAt:
            settingsSyncRole === 'standard' ? Date.now() : 0,
          errorMessage: '',
        }),
      setStatus: (status, errorMessage = '') => set({ status, errorMessage }),
      markSynced: () =>
        set({ lastSyncedAt: Date.now(), status: 'idle', errorMessage: '' }),
    }),
    {
      name: 'hw-estimator-sync-meta',
      version: 1,
      migrate: (persisted) => {
        const state = persisted as Partial<SyncState>
        return {
          ...state,
          deviceId: state.deviceId || createDeviceId(),
          settingsSyncRole: state.settingsSyncRole ?? 'jobs-only',
          settingsRoleClaimedAt:
            state.settingsRoleClaimedAt ??
            (state.settingsSyncRole === 'standard' ? Date.now() : 0),
        } as SyncState
      },
    },
  ),
)
