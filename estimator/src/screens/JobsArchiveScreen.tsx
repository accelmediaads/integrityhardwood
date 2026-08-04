import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import {
  downloadArchiveHtml,
  listArchiveJobs,
} from '../services/backup'
import { formatMoney } from '../services/calc'
import {
  customRange,
  monthRange,
  shiftMonthKey,
  yearRange,
  type ReportPeriodMode,
} from '../services/reportPeriod'
import { formatDate, todayIso } from '../utils/date'
import { Button } from '../ui/Button'
import { TextField } from '../ui/inputs'

const ARCHIVE_MODES: Array<Extract<ReportPeriodMode, 'all' | 'custom' | 'year' | 'month'>> =
  ['all', 'custom', 'year', 'month']

const MODE_LABELS: Record<(typeof ARCHIVE_MODES)[number], string> = {
  all: 'All',
  custom: 'Dates',
  year: 'Year',
  month: 'Month',
}

export function JobsArchiveScreen() {
  const navigate = useNavigate()
  const estimates = useEstimatesStore((s) => s.estimates)
  const company = useSettingsStore((s) => s.settings.company)

  const [mode, setMode] = useState<(typeof ARCHIVE_MODES)[number]>('all')
  const [monthKey, setMonthKey] = useState(() => todayIso().slice(0, 7))
  const [yearKey, setYearKey] = useState(() => todayIso().slice(0, 4))
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date()
    d.setMonth(0, 1)
    return todayIso(d)
  })
  const [customTo, setCustomTo] = useState(() => todayIso())
  const [statusMsg, setStatusMsg] = useState('')

  const range = useMemo(() => {
    if (mode === 'all') return null
    if (mode === 'month') return monthRange(monthKey)
    if (mode === 'year') return yearRange(yearKey)
    if (!customFrom || !customTo) return null
    return customRange(customFrom, customTo)
  }, [mode, monthKey, yearKey, customFrom, customTo])

  const periodLabel = range?.label ?? 'All time'
  const rows = useMemo(
    () => listArchiveJobs(estimates, range),
    [estimates, range],
  )

  const wonRevenue = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            r.estimate.status === 'accepted' || r.estimate.status === 'done',
        )
        .reduce((sum, r) => sum + r.totals.grandTotal, 0),
    [rows],
  )

  const onDownloadHtml = () => {
    const fileName = downloadArchiveHtml({
      companyName: company.name,
      periodLabel,
      rows,
    })
    setStatusMsg(`Saved ${fileName}`)
  }

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="tag">Record keeping</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream">
            Job archive
          </h1>
          <p className="mt-1 text-sm text-cream/50">
            Print or save a readable list of jobs. Filtered by estimate date.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            onClick={() => navigate('/settings?tab=sync')}
          >
            ← Backup settings
          </Button>
          <Button variant="secondary" onClick={onDownloadHtml}>
            Download HTML file
          </Button>
          <Button onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <div className="no-print mb-4 flex flex-wrap gap-2">
        {ARCHIVE_MODES.map((m) => (
          <Button
            key={m}
            variant={mode === m ? 'primary' : 'secondary'}
            onClick={() => setMode(m)}
          >
            {MODE_LABELS[m]}
          </Button>
        ))}
      </div>

      {mode === 'month' ? (
        <div className="no-print mb-6 flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setMonthKey((k) => shiftMonthKey(k, -1))}
          >
            ←
          </Button>
          <span className="min-w-40 text-center text-sm font-medium text-cream">
            {monthRange(monthKey).label}
          </span>
          <Button
            variant="secondary"
            onClick={() => setMonthKey((k) => shiftMonthKey(k, 1))}
          >
            →
          </Button>
        </div>
      ) : null}

      {mode === 'year' ? (
        <div className="no-print mb-6 flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setYearKey((k) => String(Number(k) - 1))}
          >
            ←
          </Button>
          <span className="min-w-24 text-center text-sm font-medium text-cream">
            {yearKey}
          </span>
          <Button
            variant="secondary"
            onClick={() => setYearKey((k) => String(Number(k) + 1))}
          >
            →
          </Button>
        </div>
      ) : null}

      {mode === 'custom' ? (
        <div className="no-print mb-6 flex flex-wrap items-end gap-3">
          <TextField
            label="From"
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
          />
          <TextField
            label="To"
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
          />
        </div>
      ) : null}

      {statusMsg ? (
        <p className="no-print mb-4 text-sm text-emerald-300/90">{statusMsg}</p>
      ) : null}

      {/* Printable body */}
      <div className="rounded-[4px] border border-cream/10 bg-deep p-5 print:border-0 print:bg-white print:p-0 print:text-black">
        <header className="mb-5 border-b border-cream/10 pb-4 print:border-neutral-300">
          <h2 className="font-display text-2xl font-bold text-cream print:text-black">
            {company.name || 'HW Estimator'} — Job archive
          </h2>
          <p className="mt-1 text-sm text-cream/50 print:text-neutral-600">
            Period: {periodLabel} · {rows.length} job
            {rows.length === 1 ? '' : 's'} · Won revenue {formatMoney(wonRevenue)}
          </p>
        </header>

        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-cream/45 print:text-neutral-500">
            No jobs in this period.
          </p>
        ) : (
          <ul className="divide-y divide-cream/10 print:divide-neutral-200">
            {rows.map(({ estimate, dateIso, totals }) => {
              const c = estimate.customer
              const address = [
                c.address,
                [c.city, c.state, c.zip].filter(Boolean).join(', '),
              ]
                .filter(Boolean)
                .join(' · ')
              const follow = estimate.extendedFollowUp?.inquireDate
              const notes = [estimate.job.notes, estimate.futureNotes]
                .map((n) => n?.trim())
                .filter(Boolean)

              return (
                <li
                  key={estimate.id}
                  className="break-inside-avoid py-4 print:py-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-cream print:text-black">
                      {c.name || 'Untitled job'}
                    </h3>
                    <span className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-cream/50 print:text-neutral-500">
                      {estimate.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-cream/55 print:text-neutral-600">
                    {estimate.job.jobType || 'Job'}
                    {estimate.job.squareFeet
                      ? ` · ${estimate.job.squareFeet} sq ft`
                      : ''}
                    {estimate.job.floorType
                      ? ` · ${estimate.job.floorType}`
                      : ''}
                  </p>
                  <div className="mt-2 grid gap-2 text-xs text-cream/70 sm:grid-cols-4 print:text-neutral-700">
                    <div>
                      <div className="uppercase tracking-[0.12em] text-cream/40 print:text-neutral-500">
                        Estimate
                      </div>
                      {formatDate(dateIso) || '—'}
                    </div>
                    <div>
                      <div className="uppercase tracking-[0.12em] text-cream/40 print:text-neutral-500">
                        Start
                      </div>
                      {estimate.dates.startDate
                        ? formatDate(estimate.dates.startDate)
                        : '—'}
                    </div>
                    <div>
                      <div className="uppercase tracking-[0.12em] text-cream/40 print:text-neutral-500">
                        Completion
                      </div>
                      {estimate.dates.completionDate
                        ? formatDate(estimate.dates.completionDate)
                        : '—'}
                    </div>
                    <div>
                      <div className="uppercase tracking-[0.12em] text-cream/40 print:text-neutral-500">
                        Total
                      </div>
                      <span className="font-semibold text-gold print:text-black">
                        {formatMoney(totals.grandTotal)}
                      </span>
                    </div>
                  </div>
                  {address ? (
                    <p className="mt-2 text-xs text-cream/55 print:text-neutral-600">
                      {address}
                    </p>
                  ) : null}
                  {c.phone || c.email ? (
                    <p className="text-xs text-cream/55 print:text-neutral-600">
                      {[c.phone, c.email].filter(Boolean).join(' · ')}
                    </p>
                  ) : null}
                  {estimate.job.description?.trim() ? (
                    <p className="mt-2 text-xs text-cream/65 print:text-neutral-700">
                      {estimate.job.description.trim()}
                    </p>
                  ) : null}
                  {follow ? (
                    <p className="mt-2 text-xs text-cream/60 print:text-neutral-700">
                      <span className="font-semibold">Follow-up:</span>{' '}
                      {estimate.extendedFollowUp!.category} ·{' '}
                      {formatDate(estimate.extendedFollowUp!.inquireDate)}
                      {estimate.extendedFollowUp!.description
                        ? ` — ${estimate.extendedFollowUp!.description}`
                        : ''}
                    </p>
                  ) : null}
                  {notes.length > 0 ? (
                    <p className="mt-2 whitespace-pre-wrap text-xs text-cream/60 print:text-neutral-700">
                      <span className="font-semibold">Notes:</span>
                      {'\n'}
                      {notes.join('\n')}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
