import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline'

interface SyncState {
  lastSyncedAt: number | null
  status: SyncStatus
  errorMessage: string
  /**
   * False until the first sync attempt after this page load finishes.
   * Not persisted — every refresh waits for a fresh sync when logged in.
   */
  bootSyncDone: boolean
  setStatus: (status: SyncStatus, errorMessage?: string) => void
  markSynced: () => void
  markBootSyncDone: () => void
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      lastSyncedAt: null,
      status: 'idle',
      errorMessage: '',
      bootSyncDone: false,
      setStatus: (status, errorMessage = '') => set({ status, errorMessage }),
      markSynced: () =>
        set({ lastSyncedAt: Date.now(), status: 'idle', errorMessage: '' }),
      markBootSyncDone: () => set({ bootSyncDone: true }),
    }),
    {
      name: 'hw-estimator-sync-meta',
      version: 4,
      partialize: (state) => ({
        lastSyncedAt: state.lastSyncedAt,
      }),
      migrate: () =>
        ({
          lastSyncedAt: null,
          status: 'idle',
          errorMessage: '',
          bootSyncDone: false,
        }) as SyncState,
    },
  ),
)
