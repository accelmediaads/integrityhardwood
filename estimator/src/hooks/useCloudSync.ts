import { useEffect, useRef } from 'react'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useSyncStore } from '../store/useSyncStore'
import { isApplyingRemoteSnapshot, syncNow } from '../services/sync/api'

const DEBOUNCE_MS = 2000
/** How often idle devices pull cloud changes while the app stays open. */
const POLL_INTERVAL_MS = 25_000

function isOfflineError(err: unknown): boolean {
  const message =
    err instanceof Error ? err.message : 'Could not sync with cloud.'
  return (
    err instanceof TypeError ||
    message.includes('Failed to fetch') ||
    message.includes('NetworkError')
  )
}

export function useCloudSync(): void {
  const syncToken = useSyncStore((s) => s.syncToken)
  const syncBaseUrl = useSyncStore((s) => s.syncBaseUrl)
  const setStatus = useSyncStore((s) => s.setStatus)
  const markSynced = useSyncStore((s) => s.markSynced)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initialSyncDone = useRef(false)
  const readyForPush = useRef(false)
  const syncInFlight = useRef(false)

  const runSync = async (token: string): Promise<boolean> => {
    if (!token || syncInFlight.current) return false
    syncInFlight.current = true
    setStatus('syncing')
    try {
      await syncNow(token)
      markSynced()
      return true
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not sync with cloud.'
      setStatus(isOfflineError(err) ? 'offline' : 'error', message)
      return false
    } finally {
      syncInFlight.current = false
    }
  }

  useEffect(() => {
    initialSyncDone.current = false
    readyForPush.current = false
    let estimatesReady = false
    let settingsReady = false
    let metaReady = false

    const runInitialSync = async () => {
      if (initialSyncDone.current || !syncToken) return
      initialSyncDone.current = true
      try {
        await runSync(syncToken)
      } finally {
        readyForPush.current = true
      }
    }

    const tryInitial = () => {
      if (estimatesReady && settingsReady && metaReady) {
        if (!syncToken) {
          readyForPush.current = true
          return
        }
        void runInitialSync()
      }
    }

    const unsubEstimates = useEstimatesStore.persist.onFinishHydration(() => {
      estimatesReady = true
      tryInitial()
    })
    const unsubSettings = useSettingsStore.persist.onFinishHydration(() => {
      settingsReady = true
      tryInitial()
    })
    const unsubMeta = useSyncStore.persist.onFinishHydration(() => {
      metaReady = true
      tryInitial()
    })

    if (useEstimatesStore.persist.hasHydrated()) {
      estimatesReady = true
    }
    if (useSettingsStore.persist.hasHydrated()) {
      settingsReady = true
    }
    if (useSyncStore.persist.hasHydrated()) {
      metaReady = true
    }
    tryInitial()

    return () => {
      unsubEstimates()
      unsubSettings()
      unsubMeta()
    }
    // runSync closes over setStatus/markSynced; re-run when token/url change.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional token/url deps
  }, [syncToken, syncBaseUrl, setStatus, markSynced])

  // Debounced push when local estimates or settings change.
  useEffect(() => {
    if (!syncToken) return

    const schedulePush = () => {
      if (!readyForPush.current || isApplyingRemoteSnapshot()) return
      if (debounceRef.current) clearTimeout(debounceRef.current)
      const tryPush = () => {
        if (syncInFlight.current) {
          debounceRef.current = setTimeout(tryPush, 500)
          return
        }
        void runSync(syncToken)
      }
      debounceRef.current = setTimeout(tryPush, DEBOUNCE_MS)
    }

    const unsubEstimates = useEstimatesStore.subscribe(schedulePush)
    const unsubSettings = useSettingsStore.subscribe(schedulePush)

    return () => {
      unsubEstimates()
      unsubSettings()
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional token/url deps
  }, [syncToken, syncBaseUrl, setStatus, markSynced])

  // Periodic pull + sync when the tab/app becomes visible again.
  useEffect(() => {
    if (!syncToken) return

    const pullIfReady = () => {
      if (!readyForPush.current || isApplyingRemoteSnapshot()) return
      if (syncInFlight.current) return
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return
      }
      void runSync(syncToken)
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullIfReady()
    }

    const onFocus = () => pullIfReady()

    const intervalId = setInterval(pullIfReady, POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional token/url deps
  }, [syncToken, syncBaseUrl, setStatus, markSynced])
}
