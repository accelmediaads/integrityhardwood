import { useNavigate } from 'react-router-dom'
import { syncNow } from '../../services/sync/api'
import { useSyncStore } from '../../store/useSyncStore'
import { Button } from '../../ui/Button'

/** Home-screen sync trigger. Sends you to Settings if sync isn't set up yet. */
export function SyncNowButton() {
  const navigate = useNavigate()
  const syncToken = useSyncStore((s) => s.syncToken)
  const status = useSyncStore((s) => s.status)
  const errorMessage = useSyncStore((s) => s.errorMessage)
  const setStatus = useSyncStore((s) => s.setStatus)
  const markSynced = useSyncStore((s) => s.markSynced)

  const onClick = async () => {
    if (!syncToken) {
      navigate('/settings?tab=sync')
      return
    }
    setStatus('syncing')
    try {
      await syncNow(syncToken)
      markSynced()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not sync with cloud.'
      setStatus('error', message)
    }
  }

  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)

  const label =
    status === 'syncing'
      ? 'Syncing…'
      : status === 'error'
        ? 'Sync failed — retry'
        : status === 'offline'
          ? 'Offline — retry sync'
          : 'Sync'

  const lastSyncedHint =
    lastSyncedAt != null
      ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}`
      : 'Auto-syncs in the background when set up'

  return (
    <Button
      variant="secondary"
      onClick={() => void onClick()}
      disabled={status === 'syncing'}
      title={
        !syncToken
          ? 'Set up sync in Settings (one-time)'
          : errorMessage || lastSyncedHint
      }
      className={status === 'error' ? 'text-red-400' : undefined}
    >
      {label}
    </Button>
  )
}
