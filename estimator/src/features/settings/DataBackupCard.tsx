import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  downloadJsonBackup,
  parseBackupJson,
  restoreFromBackup,
} from '../../services/backup'
import { useEstimatesStore } from '../../store/useEstimatesStore'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

export function DataBackupCard() {
  const navigate = useNavigate()
  const jobCount = useEstimatesStore((s) => s.estimates.length)
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const onDownload = (lite: boolean) => {
    setError('')
    try {
      const result = downloadJsonBackup({ lite })
      setMessage(
        lite
          ? `Saved lite backup (${result.jobCount} jobs, no photo/PDF data) as ${result.fileName}`
          : `Saved full backup (${result.jobCount} jobs) as ${result.fileName}`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create backup.')
    }
  }

  const onRestoreFile = async (file: File | undefined) => {
    setError('')
    setMessage('')
    if (!file) return
    try {
      const text = await file.text()
      const backup = parseBackupJson(text)
      const count = backup.snapshot.estimates.length
      const liteNote = backup.lite
        ? ' This is a lite backup (attachments may be empty).'
        : ''
      const ok = window.confirm(
        `Restore ${count} job(s) and settings from this backup?\n\nThis replaces all jobs and settings on this device and updates the cloud shop copy.${liteNote}`,
      )
      if (!ok) return
      setMessage('Restoring and syncing to cloud…')
      const result = await restoreFromBackup(backup)
      setMessage(
        result.pushedToCloud
          ? `Restored ${count} job(s) and settings. Cloud copy updated — refresh will keep this restore.`
          : `Restored ${count} job(s) and settings on this device. Cloud push failed — stay online and use Sync, or restore again.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore backup.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Card
      id="data-backup"
      title="Backup & archive"
      description="Download a record-keeping copy of every job, or open a printable archive by date."
    >
      <div className="space-y-5">
        <section>
          <h3 className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            JSON backup
          </h3>
          <p className="mt-1 text-sm text-cream/50">
            One file with all jobs, settings, follow-ups, and notes
            {jobCount ? ` (${jobCount} job${jobCount === 1 ? '' : 's'} now)` : ''}.
            Keep a copy for records or move to another device.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => onDownload(false)}>Download full backup</Button>
            <Button variant="secondary" onClick={() => onDownload(true)}>
              Download lite (no files)
            </Button>
            <Button
              variant="secondary"
              onClick={() => fileRef.current?.click()}
            >
              Restore from file…
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void onRestoreFile(e.target.files?.[0])}
            />
          </div>
        </section>

        <section className="border-t border-cream/10 pt-5">
          <h3 className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Printable job archive
          </h3>
          <p className="mt-1 text-sm text-cream/50">
            Choose all jobs, a date range, a year, or a month — then print or
            save as an HTML file for paper records.
          </p>
          <div className="mt-3">
            <Button
              variant="secondary"
              onClick={() => navigate('/settings/archive')}
            >
              Open printable archive
            </Button>
          </div>
        </section>

        {message ? (
          <p className="text-sm text-emerald-300/90">{message}</p>
        ) : null}
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
      </div>
    </Card>
  )
}
