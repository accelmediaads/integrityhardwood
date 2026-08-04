import { useState } from 'react'
import { syncNow } from '../../services/sync/api'
import {
  APP_VERSION,
  checkForUpdate,
  downloadUpdate,
  isNativeApp,
  type UpdateInfo,
} from '../../services/update/appUpdate'
import { useSyncStore } from '../../store/useSyncStore'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/inputs'

function formatSyncedAt(ts: number | null): string {
  if (!ts) return 'Never'
  return new Date(ts).toLocaleString()
}

type UpdateState =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'result'; info: UpdateInfo }
  | { phase: 'error'; message: string }

export function CloudSyncCard() {
  const syncToken = useSyncStore((s) => s.syncToken)
  const syncBaseUrl = useSyncStore((s) => s.syncBaseUrl)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const status = useSyncStore((s) => s.status)
  const errorMessage = useSyncStore((s) => s.errorMessage)
  const settingsSyncRole = useSyncStore((s) => s.settingsSyncRole)
  const setSyncToken = useSyncStore((s) => s.setSyncToken)
  const setSyncBaseUrl = useSyncStore((s) => s.setSyncBaseUrl)
  const setSettingsSyncRole = useSyncStore((s) => s.setSettingsSyncRole)
  const setStatus = useSyncStore((s) => s.setStatus)
  const markSynced = useSyncStore((s) => s.markSynced)
  const [draftCode, setDraftCode] = useState(syncToken)
  const [draftUrl, setDraftUrl] = useState(syncBaseUrl)
  const [update, setUpdate] = useState<UpdateState>({ phase: 'idle' })

  const onCheckUpdate = async () => {
    setUpdate({ phase: 'checking' })
    try {
      const info = await checkForUpdate()
      setUpdate({ phase: 'result', info })
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not check for updates.'
      setUpdate({ phase: 'error', message })
    }
  }

  const save = () => {
    setSyncBaseUrl(draftUrl)
    setSyncToken(draftCode.trim())
  }

  const onSyncNow = async () => {
    if (!syncToken) {
      setStatus('error', 'Enter and save a sync code first.')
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

  const chooseSettingsRole = async (
    role: 'standard' | 'jobs-only',
  ) => {
    setSettingsSyncRole(role)
    if (!syncToken) return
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

  const statusLabel =
    status === 'syncing'
      ? 'Syncing…'
      : status === 'error'
        ? 'Sync error'
        : status === 'offline'
          ? 'Offline (saved locally)'
          : syncToken
            ? 'Up to date'
            : 'Not configured'

  return (
    <Card
      id="cloud-sync"
      title="Cloud Sync"
      description="One-time setup: save the same sync code on every device. After that, jobs stay shared automatically — edits upload within a few seconds, and open devices refresh in the background. One standard device publishes Settings; all other devices pull that standard."
    >
      <div className="grid gap-3">
        <TextField
          label="Cloud site URL"
          type="url"
          autoComplete="off"
          value={draftUrl}
          onChange={(e) => setDraftUrl(e.target.value)}
          placeholder="http://192.168.1.10:8787"
        />
        <p className="text-xs text-cream/40 -mt-1">
          Same Wi‑Fi: run <code className="text-cream/60">npm run sync:server</code>{' '}
          on your PC and paste the Wi‑Fi URL it prints. Leave blank only when
          using the Netlify website itself.
        </p>
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <TextField
            label="Sync code"
            type="password"
            autoComplete="off"
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value)}
            placeholder="At least 8 characters — same on every device"
          />
          <Button variant="secondary" onClick={save}>
            Save
          </Button>
        </div>
        <div className="rounded-[4px] border border-cream/10 bg-dark/30 p-4">
          <p className="text-sm font-medium text-cream">
            This device’s sync role
          </p>
          <p className="mt-1 text-xs text-cream/50">
            Choose Standard on one device only. Other devices still upload new
            jobs and job edits, but cannot replace worksheet, pricing, or
            company Settings.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant={
                settingsSyncRole === 'standard' ? 'primary' : 'secondary'
              }
              onClick={() => void chooseSettingsRole('standard')}
              disabled={status === 'syncing'}
            >
              Standard settings device
            </Button>
            <Button
              variant={
                settingsSyncRole === 'jobs-only' ? 'primary' : 'secondary'
              }
              onClick={() => void chooseSettingsRole('jobs-only')}
              disabled={status === 'syncing'}
            >
              Jobs-only device
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-cream/60">
          Status:{' '}
          <span
            className={
              status === 'error'
                ? 'text-red-400'
                : status === 'syncing'
                  ? 'text-gold'
                  : 'text-cream'
            }
          >
            {statusLabel}
          </span>
        </span>
        <span className="text-cream/40">·</span>
        <span className="text-cream/60">
          Last synced: {formatSyncedAt(lastSyncedAt)}
        </span>
        {syncToken ? (
          <Button variant="secondary" onClick={() => void onSyncNow()}>
            Sync now
          </Button>
        ) : null}
      </div>
      {syncToken ? (
        <p className="mt-2 text-xs text-cream/40">
          Sync now is optional — the app already syncs on open, after edits, when
          you return to this tab, and every ~25 seconds while open.
        </p>
      ) : null}

      {errorMessage ? (
        <p className="mt-3 text-sm text-red-400">{errorMessage}</p>
      ) : null}

      <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs text-cream/40">
        <li>
          Website (recommended): deploy to Netlify, set{' '}
          <code className="text-cream/60">HW_SYNC_SALT</code>, leave Cloud site
          URL blank, enter the same sync code on every device, tap Save.
        </li>
        <li>
          Same Wi‑Fi only: run{' '}
          <code className="text-cream/60">npm run sync:server</code> on your PC
          and paste that Wi‑Fi URL into Cloud site URL on phones/tablets.
        </li>
        <li>
          Set one device to Standard settings device. Leave tablets and other
          devices set to Jobs-only device.
        </li>
        <li>
          After setup, keep working — you do not need to sync manually each time.
        </li>
      </ol>

      {isNativeApp() ? (
      <div className="mt-6 border-t border-cream/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-cream">App updates</p>
            <p className="text-xs text-cream/50">
              Installed version {APP_VERSION}. Checks your Cloud site URL for a
              newer build.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void onCheckUpdate()}
            disabled={update.phase === 'checking'}
          >
            {update.phase === 'checking' ? 'Checking…' : 'Check for update'}
          </Button>
        </div>

        {update.phase === 'result' && update.info.updateAvailable ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[4px] border border-gold/30 bg-gold/5 px-3 py-2.5">
            <span className="text-sm text-cream">
              Update available (v{update.info.latestVersion}).
            </span>
            <Button onClick={() => downloadUpdate(update.info.apkUrl)}>
              Download &amp; install
            </Button>
            <span className="text-xs text-cream/40">
              Open the downloaded file to install over the current app — your
              estimates are kept.
            </span>
          </div>
        ) : null}

        {update.phase === 'result' &&
        !update.info.updateAvailable &&
        !update.info.apkAvailable ? (
          <p className="mt-3 text-sm text-amber-400">
            No APK on the sync server yet. On your PC run{' '}
            <code className="text-cream/70">npm run android:apk</code>, then
            check again.
          </p>
        ) : null}

        {update.phase === 'result' &&
        !update.info.updateAvailable &&
        update.info.apkAvailable ? (
          <p className="mt-3 text-sm text-emerald-400">
            You’re on the latest published build (v{update.info.latestVersion}).
            Rebuild the APK on your PC after code changes, then check again.
          </p>
        ) : null}

        {update.phase === 'error' ? (
          <p className="mt-3 text-sm text-red-400">{update.message}</p>
        ) : null}
      </div>
      ) : null}
    </Card>
  )
}
