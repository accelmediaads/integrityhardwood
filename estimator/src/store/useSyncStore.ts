import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline'

interface SyncState {
  lastSyncedAt: number | null
  status: SyncStatus
  errorMessage: string
  setStatus: (status: SyncStatus, errorMessage?: string) => void
  markSynced: () => void
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      lastSyncedAt: null,
      status: 'idle',
      errorMessage: '',
      setStatus: (status, errorMessage = '') => set({ status, errorMessage }),
      markSynced: () =>
        set({ lastSyncedAt: Date.now(), status: 'idle', errorMessage: '' }),
    }),
    {
      name: 'hw-estimator-sync-meta',
      version: 3,
      migrate: () =>
        ({
          lastSyncedAt: null,
          status: 'idle',
          errorMessage: '',
        }) as SyncState,
    },
  ),
)
