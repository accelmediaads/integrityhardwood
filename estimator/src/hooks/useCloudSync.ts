import { useEffect, useRef } from 'react'
import { useAuthStore } from '../store/useAuthStore'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useSyncStore } from '../store/useSyncStore'
import { isApplyingRemoteSnapshot, syncNowWithStatus } from '../services/sync/api'

const DEBOUNCE_MS = 2000
/** How often idle devices pull cloud changes while the app stays open. */
const POLL_INTERVAL_MS = 25_000

export function useCloudSync(): void {
  const setStatus = useSyncStore((s) => s.setStatus)
  const markSynced = useSyncStore((s) => s.markSynced)
  const markBootSyncDone = useSyncStore((s) => s.markBootSyncDone)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initialSyncDone = useRef(false)
  const readyForPush = useRef(false)
  const syncInFlight = useRef(false)

  const runSync = async (): Promise<boolean> => {
    if (syncInFlight.current) return false
    syncInFlight.current = true
    try {
      return await syncNowWithStatus()
    } finally {
      syncInFlight.current = false
    }
  }

  // Sync as soon as local stores finish hydrating (every full page load / refresh).
  useEffect(() => {
    initialSyncDone.current = false
    readyForPush.current = false
    let estimatesReady = false
    let settingsReady = false
    let authReady = false
    let cancelled = false

    const runInitialSync = async () => {
      if (initialSyncDone.current) return
      initialSyncDone.current = true
      setStatus('syncing')
      try {
        // Strict Mode remounts can leave a prior sync in flight — wait it out.
        while (syncInFlight.current) {
          await new Promise((r) => setTimeout(r, 40))
          if (cancelled) return
        }
        if (!cancelled) await runSync()
      } finally {
        if (!cancelled) {
          readyForPush.current = true
          markBootSyncDone()
        }
      }
    }

    const tryInitial = () => {
      if (estimatesReady && settingsReady && authReady) {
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
    const unsubAuth = useAuthStore.persist.onFinishHydration(() => {
      authReady = true
      tryInitial()
    })

    if (useEstimatesStore.persist.hasHydrated()) estimatesReady = true
    if (useSettingsStore.persist.hasHydrated()) settingsReady = true
    if (useAuthStore.persist.hasHydrated()) authReady = true
    tryInitial()

    return () => {
      cancelled = true
      unsubEstimates()
      unsubSettings()
      unsubAuth()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, [setStatus, markSynced, markBootSyncDone])

  // Debounced push when local estimates or roles change.
  // Settings stay on this device and never trigger cloud sync.
  useEffect(() => {
    const schedulePush = () => {
      if (!readyForPush.current || isApplyingRemoteSnapshot()) return
      if (debounceRef.current) clearTimeout(debounceRef.current)
      const tryPush = () => {
        if (syncInFlight.current) {
          debounceRef.current = setTimeout(tryPush, 500)
          return
        }
        void runSync()
      }
      debounceRef.current = setTimeout(tryPush, DEBOUNCE_MS)
    }

    const unsubEstimates = useEstimatesStore.subscribe(schedulePush)
    const unsubAuth = useAuthStore.subscribe(schedulePush)

    return () => {
      unsubEstimates()
      unsubAuth()
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, [setStatus, markSynced])

  // Periodic pull + sync when the tab/app becomes visible, comes online, or
  // is restored from the browser back-forward cache after a refresh-like show.
  useEffect(() => {
    const pullIfReady = () => {
      if (!readyForPush.current || isApplyingRemoteSnapshot()) return
      if (syncInFlight.current) return
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return
      }
      void runSync()
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullIfReady()
    }
    const onFocus = () => pullIfReady()
    const onOnline = () => pullIfReady()
    const onPageShow = (event: PageTransitionEvent) => {
      // bfcache restore — treat like a refresh and pull again.
      if (event.persisted) pullIfReady()
    }

    const intervalId = setInterval(pullIfReady, POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    window.addEventListener('pageshow', onPageShow)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pageshow', onPageShow)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, [setStatus, markSynced])
}
