import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { computeTotals, formatMoney } from '../services/calc'
import { downloadJobIcs } from '../services/ics'
import { listScheduledJobs } from '../services/schedule'
import { statusBadgeLabel } from '../services/followUp'
import { formatDate, todayIso } from '../utils/date'
import { Button } from '../ui/Button'
import { useAuthStore } from '../store/useAuthStore'
import type { EstimateStatus } from '../types/estimate'

const statusStyles: Record<EstimateStatus, string> = {
  draft: 'bg-cream/10 text-cream/70',
  sent: 'bg-gold/15 text-gold',
  deferred: 'bg-violet-500/15 text-violet-300',
  accepted: 'bg-green-500/15 text-green-400',
  done: 'bg-emerald-500/15 text-emerald-300',
  declined: 'bg-red-500/15 text-red-400',
}

type ViewMode = 'month' | 'year' | 'all'

function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthTitle(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}

export function ScheduleScreen() {
  const navigate = useNavigate()
  const estimates = useEstimatesStore((s) => s.estimates)
  const canOpenEstimate = useAuthStore((s) => s.canOpenEstimate)
  const [view, setView] = useState<ViewMode>('month')
  const [monthKey, setMonthKey] = useState(() => todayIso().slice(0, 7))
  const [yearKey, setYearKey] = useState(() => todayIso().slice(0, 4))

  const jobs = useMemo(() => {
    if (view === 'month') {
      return listScheduledJobs(estimates, { monthKey })
    }
    if (view === 'year') {
      return listScheduledJobs(estimates, { yearKey })
    }
    return listScheduledJobs(estimates)
  }, [estimates, view, monthKey, yearKey])

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="tag">On the calendar</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream">
            Schedule
          </h1>
          <p className="mt-1 text-sm text-cream/50">
            Jobs with start dates ·{' '}
            {view === 'month'
              ? monthTitle(monthKey)
              : view === 'year'
                ? yearKey
                : 'All upcoming'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['month', 'year', 'all'] as ViewMode[]).map((mode) => (
            <Button
              key={mode}
              variant={view === mode ? 'primary' : 'secondary'}
              onClick={() => setView(mode)}
            >
              {mode === 'month' ? 'Month' : mode === 'year' ? 'Year' : 'All'}
            </Button>
          ))}
        </div>
      </div>

      {view === 'month' ? (
        <div className="mb-4 flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => setMonthKey((k) => shiftMonth(k, -1))}
          >
            ← Prev
          </Button>
          <span className="font-display text-lg text-cream">
            {monthTitle(monthKey)}
          </span>
          <Button
            variant="ghost"
            onClick={() => setMonthKey((k) => shiftMonth(k, 1))}
          >
            Next →
          </Button>
        </div>
      ) : null}

      {view === 'year' ? (
        <div className="mb-4 flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() =>
              setYearKey((k) => String(Number(k) - 1))
            }
          >
            ← Prev
          </Button>
          <span className="font-display text-lg text-cream">{yearKey}</span>
          <Button
            variant="ghost"
            onClick={() =>
              setYearKey((k) => String(Number(k) + 1))
            }
          >
            Next →
          </Button>
        </div>
      ) : null}

      {jobs.length === 0 ? (
        <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep p-12 text-center">
          <p className="font-display text-lg font-semibold text-cream">
            No scheduled jobs
          </p>
          <p className="mt-1 text-sm text-cream/50">
            Set a start date on an estimate to see it here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[4px] border border-cream/10 bg-deep">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-cream/10 text-[0.65rem] uppercase tracking-[0.18em] text-gold">
              <tr>
                <th className="px-5 py-4 font-medium">Start</th>
                <th className="px-5 py-4 font-medium">End</th>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Job</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 text-right font-medium">Total</th>
                <th className="px-5 py-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/5">
              {jobs.map(({ estimate, startDate, completionDate, active }) => {
                const totals = computeTotals(estimate)
                return (
                  <tr
                    key={estimate.id}
                    className={`transition hover:bg-cream/5 ${
                      active ? 'bg-green-500/5' : ''
                    }`}
                  >
                    <td className="px-5 py-4 text-cream/70">
                      {formatDate(startDate)}
                      {active ? (
                        <span className="ml-2 text-[0.6rem] font-semibold uppercase tracking-wide text-green-400">
                          Active
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-cream/60">
                      {formatDate(completionDate)}
                    </td>
                    <td className="px-5 py-4">
                      {canOpenEstimate(estimate) ? (
                        <button
                          type="button"
                          className="font-display text-base font-semibold text-cream transition hover:text-gold"
                          onClick={() => navigate(`/estimate/${estimate.id}`)}
                        >
                          {estimate.customer.name || 'Untitled'}
                        </button>
                      ) : (
                        <span className="font-display text-base font-semibold text-cream">
                          {estimate.customer.name || 'Untitled'}
                        </span>
                      )}
                      {estimate.customer.city ? (
                        <div className="text-xs text-cream/40">
                          {estimate.customer.city}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 text-cream/60">
                      {estimate.job.jobType || '—'}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[0.65rem] font-semibold tracking-wide ${statusStyles[estimate.status]} ${
                          estimate.status === 'deferred'
                            ? 'normal-case'
                            : 'uppercase'
                        }`}
                      >
                        {statusBadgeLabel(estimate)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right font-semibold text-gold">
                      {formatMoney(totals.grandTotal)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        {canOpenEstimate(estimate) ? (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              navigate(`/estimate/${estimate.id}`)
                            }
                          >
                            Open
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          title={
                            estimate.dates.startDate
                              ? 'Download calendar event'
                              : 'Set a start date first'
                          }
                          disabled={!estimate.dates.startDate}
                          onClick={() => downloadJobIcs(estimate)}
                        >
                          ICS
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
