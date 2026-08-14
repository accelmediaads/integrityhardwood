import type { Estimate } from '../types/estimate'
import type { LocalSnapshot } from './snapshot'
import { captureSnapshot, applySnapshot } from './snapshot'
import {
  fetchRemoteSnapshotQuiet,
  pushLocalSnapshotAuthoritative,
} from './sync/api'
import { downloadBlob } from './jobFiles'
import { computeTotals, formatMoney } from './calc'
import {
  filterEstimatesByRange,
  reportDateIso,
  type ReportDateRange,
} from './reportPeriod'
import { formatDate, todayIso } from '../utils/date'
import { useEstimatesStore } from '../store/useEstimatesStore'
import type { CloudSnapshot } from './sync/types'

/** Marker so restore can validate the file. */
export const BACKUP_FORMAT = 'hw-estimator-backup' as const
export const BACKUP_VERSION = 1

export interface HwEstimatorBackup {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: number
  /** When true, photos/files data URLs were stripped. */
  lite?: boolean
  snapshot: LocalSnapshot
}

export interface ArchiveJobRow {
  estimate: Estimate
  dateIso: string
  totals: ReturnType<typeof computeTotals>
}

function stampFileDate(now = new Date()): string {
  return todayIso(now)
}

/** Drop large data URLs so the backup stays emailable / shareable. */
export function stripAttachmentsFromEstimates(
  estimates: Estimate[],
): Estimate[] {
  return estimates.map((e) => ({
    ...e,
    photos: (e.photos ?? []).map((p) => ({
      ...p,
      dataUrl: '',
    })),
    files: (e.files ?? []).map((f) => ({
      ...f,
      dataUrl: '',
    })),
  }))
}

export function buildBackup(opts?: { lite?: boolean }): HwEstimatorBackup {
  const snapshot = captureSnapshot()
  const lite = Boolean(opts?.lite)
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    lite: lite || undefined,
    snapshot: lite
      ? {
          ...snapshot,
          estimates: stripAttachmentsFromEstimates(snapshot.estimates),
        }
      : snapshot,
  }
}

export function backupFileName(opts?: {
  lite?: boolean
  now?: Date
}): string {
  const stamp = stampFileDate(opts?.now)
  return opts?.lite
    ? `hw-estimator-backup-lite-${stamp}.json`
    : `hw-estimator-backup-${stamp}.json`
}

export function downloadJsonBackup(opts?: { lite?: boolean }): {
  jobCount: number
  fileName: string
  lite: boolean
} {
  const lite = Boolean(opts?.lite)
  const backup = buildBackup({ lite })
  const fileName = backupFileName({ lite })
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  })
  downloadBlob(blob, fileName)
  return {
    jobCount: backup.snapshot.estimates.length,
    fileName,
    lite,
  }
}

export function parseBackupJson(raw: string): HwEstimatorBackup {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file is empty or invalid.')
  }
  const obj = parsed as Record<string, unknown>

  // Native snapshot shape (from an older export / sync dump)
  if (Array.isArray(obj.estimates) && obj.settings && !obj.format) {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt:
        typeof obj.savedAt === 'number' ? obj.savedAt : Date.now(),
      snapshot: {
        revision:
          typeof obj.revision === 'number' ? obj.revision : Date.now(),
        savedAt:
          typeof obj.savedAt === 'number' ? obj.savedAt : Date.now(),
        estimates: obj.estimates as Estimate[],
        settings: obj.settings as LocalSnapshot['settings'],
        settingsUpdatedAt:
          typeof obj.settingsUpdatedAt === 'number'
            ? obj.settingsUpdatedAt
            : undefined,
        deletedEstimates:
          obj.deletedEstimates &&
          typeof obj.deletedEstimates === 'object'
            ? (obj.deletedEstimates as Record<string, number>)
            : undefined,
        roles: Array.isArray(obj.roles)
          ? (obj.roles as LocalSnapshot['roles'])
          : undefined,
        rolesUpdatedAt:
          typeof obj.rolesUpdatedAt === 'number'
            ? obj.rolesUpdatedAt
            : undefined,
      },
    }
  }

  if (obj.format !== BACKUP_FORMAT) {
    throw new Error('This does not look like an HW Estimator backup file.')
  }
  const snapshot = obj.snapshot as LocalSnapshot | undefined
  if (!snapshot || !Array.isArray(snapshot.estimates) || !snapshot.settings) {
    throw new Error('Backup is missing jobs or settings.')
  }
  return {
    format: BACKUP_FORMAT,
    version: typeof obj.version === 'number' ? obj.version : BACKUP_VERSION,
    exportedAt:
      typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    lite: Boolean(obj.lite),
    snapshot,
  }
}

/**
 * Overwrites local estimates + settings with the backup, stamps them as newest,
 * and pushes to the cloud so the next sync/refresh cannot revert the restore.
 */
export async function restoreFromBackup(
  backup: HwEstimatorBackup,
): Promise<{ pushedToCloud: boolean }> {
  const now = Date.now()
  const restoredIds = new Set(backup.snapshot.estimates.map((e) => e.id))
  const deletedEstimates: Record<string, number> = {
    ...(backup.snapshot.deletedEstimates ?? {}),
  }

  // Tombstone jobs that exist locally (or on cloud) but are not in the backup,
  // otherwise merge will bring them back on the next sync.
  for (const estimate of useEstimatesStore.getState().estimates) {
    if (!restoredIds.has(estimate.id)) deletedEstimates[estimate.id] = now
  }

  const remote = await fetchRemoteSnapshotQuiet()
  if (remote?.estimates) {
    for (const estimate of remote.estimates) {
      if (!restoredIds.has(estimate.id)) deletedEstimates[estimate.id] = now
    }
  }

  const estimates = backup.snapshot.estimates.map((estimate) => ({
    ...estimate,
    updatedAt: Math.max(estimate.updatedAt ?? 0, now),
    syncVersion: (estimate.syncVersion ?? 0) + 1,
  }))

  const snapshot: CloudSnapshot = {
    revision: now,
    savedAt: now,
    settingsUpdatedAt: now,
    rolesUpdatedAt: backup.snapshot.roles?.length ? now : undefined,
    settings: backup.snapshot.settings,
    roles: backup.snapshot.roles,
    estimates,
    deletedEstimates,
  }

  applySnapshot(snapshot, { asLocalAuthority: true })

  try {
    await pushLocalSnapshotAuthoritative()
    return { pushedToCloud: true }
  } catch {
    // Local restore still applied; cloud push can retry on the next sync.
    return { pushedToCloud: false }
  }
}

export function listArchiveJobs(
  estimates: Estimate[],
  range: ReportDateRange | null,
): ArchiveJobRow[] {
  const filtered = filterEstimatesByRange(estimates, range)
  return filtered
    .map((estimate) => ({
      estimate,
      dateIso: reportDateIso(estimate),
      totals: computeTotals(estimate),
    }))
    .sort((a, b) => {
      const byDate = b.dateIso.localeCompare(a.dateIso)
      if (byDate !== 0) return byDate
      return (b.estimate.updatedAt ?? 0) - (a.estimate.updatedAt ?? 0)
    })
}

export function archivePrintFileName(
  label: string,
  now = new Date(),
): string {
  const safe = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return `hw-estimator-jobs-${safe || 'all'}-${stampFileDate(now)}.html`
}

/** Build a self-contained printable HTML document for download. */
export function buildArchiveHtml(opts: {
  companyName: string
  periodLabel: string
  rows: ArchiveJobRow[]
  generatedAt?: Date
}): string {
  const generated = opts.generatedAt ?? new Date()
  const generatedLabel = generated.toLocaleString('en-US')
  const revenue = opts.rows
    .filter(
      (r) => r.estimate.status === 'accepted' || r.estimate.status === 'done',
    )
    .reduce((sum, r) => sum + r.totals.grandTotal, 0)

  const jobBlocks = opts.rows
    .map((row) => {
      const e = row.estimate
      const c = e.customer
      const address = [c.address, [c.city, c.state, c.zip].filter(Boolean).join(', ')]
        .filter(Boolean)
        .join(' · ')
      const follow = e.extendedFollowUp?.inquireDate
        ? `${e.extendedFollowUp.category}: ${formatDate(e.extendedFollowUp.inquireDate)}${
            e.extendedFollowUp.description
              ? ` — ${escapeHtml(e.extendedFollowUp.description)}`
              : ''
          }`
        : ''
      const notes = [e.job.notes, e.futureNotes]
        .map((n) => n?.trim())
        .filter(Boolean)
        .map((n) => escapeHtml(n!))
        .join('<br/>')

      return `<article class="job">
  <header>
    <h2>${escapeHtml(c.name || 'Untitled job')}</h2>
    <span class="status">${escapeHtml(e.status)}</span>
  </header>
  <p class="meta">${escapeHtml(e.job.jobType || 'Job')}${
    e.job.squareFeet ? ` · ${e.job.squareFeet} sq ft` : ''
  }${e.job.floorType ? ` · ${escapeHtml(e.job.floorType)}` : ''}</p>
  <dl>
    <div><dt>Estimate date</dt><dd>${formatDate(row.dateIso) || '—'}</dd></div>
    <div><dt>Start</dt><dd>${e.dates.startDate ? formatDate(e.dates.startDate) : '—'}</dd></div>
    <div><dt>Completion</dt><dd>${e.dates.completionDate ? formatDate(e.dates.completionDate) : '—'}</dd></div>
    <div><dt>Total</dt><dd class="money">${formatMoney(row.totals.grandTotal)}</dd></div>
  </dl>
  ${address ? `<p class="contact">${escapeHtml(address)}</p>` : ''}
  ${c.phone || c.email ? `<p class="contact">${escapeHtml([c.phone, c.email].filter(Boolean).join(' · '))}</p>` : ''}
  ${e.job.description?.trim() ? `<p class="desc">${escapeHtml(e.job.description.trim())}</p>` : ''}
  ${follow ? `<p class="follow"><strong>Follow-up:</strong> ${follow}</p>` : ''}
  ${notes ? `<p class="notes"><strong>Notes:</strong><br/>${notes}</p>` : ''}
</article>`
    })
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(opts.companyName || 'HW Estimator')} — Job archive (${escapeHtml(opts.periodLabel)})</title>
<style>
  :root { color-scheme: light; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; margin: 0; padding: 24px; background: #fff; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #555; font-size: 13px; margin-bottom: 20px; }
  .summary { display: flex; gap: 24px; flex-wrap: wrap; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #ccc; font-size: 14px; }
  .job { break-inside: avoid; page-break-inside: avoid; border-top: 1px solid #ddd; padding: 16px 0; }
  .job header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .job h2 { font-size: 16px; margin: 0; }
  .status { text-transform: uppercase; font-size: 11px; letter-spacing: 0.08em; color: #444; }
  .meta { margin: 4px 0 8px; color: #555; font-size: 13px; }
  dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 0 0 8px; font-size: 12px; }
  dt { color: #777; text-transform: uppercase; letter-spacing: 0.06em; font-size: 10px; }
  dd { margin: 2px 0 0; }
  .money { font-weight: 700; }
  .contact, .desc, .follow, .notes { margin: 4px 0; font-size: 12px; color: #333; }
  @media print {
    body { padding: 0; }
    .job { page-break-inside: avoid; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(opts.companyName || 'HW Estimator')} — Job archive</h1>
  <p class="sub">Period: ${escapeHtml(opts.periodLabel)} · Generated ${escapeHtml(generatedLabel)}</p>
  <div class="summary">
    <div><strong>${opts.rows.length}</strong> jobs</div>
    <div>Won revenue: <strong>${formatMoney(revenue)}</strong></div>
  </div>
  ${jobBlocks || '<p>No jobs in this period.</p>'}
</body>
</html>`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function downloadArchiveHtml(opts: {
  companyName: string
  periodLabel: string
  rows: ArchiveJobRow[]
}): string {
  const html = buildArchiveHtml(opts)
  const fileName = archivePrintFileName(opts.periodLabel)
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), fileName)
  return fileName
}
