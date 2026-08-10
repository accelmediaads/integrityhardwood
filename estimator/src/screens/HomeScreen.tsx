import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { createEstimate } from '../services/estimateFactory'
import { createFinishedJob } from '../services/finishedJob'
import { computeTotals, formatMoney } from '../services/calc'
import {
  DEFAULT_LIST_FILTERS,
  filterAndSortEstimates,
  type EstimateListFilters,
  type EstimateSortKey,
  type SortDir,
} from '../services/estimateList'
import {
  FOLLOW_UP_STALE_DAYS,
  followUpAgeDays,
  listDueExtendedFollowUps,
  listStaleFollowUps,
  maintenanceFollowUpFromFinishedJob,
  maintenanceFollowUpKind,
  MAINTENANCE_FOLLOW_UP_KINDS,
  statusBadgeLabel,
  suggestedMaintenanceInquireDate,
  type MaintenanceFollowUpKind,
} from '../services/followUp'
import { remindersForEstimate, listFinishedJobs, type ReminderKind } from '../services/reminders'
import { currentMonthSummary } from '../services/csvExport'
import { updateEstimatePricing } from '../services/updatePricing'
import { formatDate } from '../utils/date'
import { Button } from '../ui/Button'
import { AddFinishedJobModal } from '../features/home/AddFinishedJobModal'
import { useAuthStore } from '../store/useAuthStore'
import type { Estimate, EstimateStatus } from '../types/estimate'

const statusStyles: Record<EstimateStatus, string> = {
  draft: 'bg-cream/10 text-cream/70',
  sent: 'bg-gold/15 text-gold',
  deferred: 'bg-violet-500/15 text-violet-300',
  accepted: 'bg-green-500/15 text-green-400',
  done: 'bg-emerald-500/15 text-emerald-300',
  declined: 'bg-red-500/15 text-red-400',
}

const reminderStyles: Record<ReminderKind, string> = {
  stale_bid: 'bg-amber-500/15 text-amber-300',
  extended_followup: 'bg-violet-500/15 text-violet-300',
  starting_soon: 'bg-sky-500/15 text-sky-300',
  in_progress: 'bg-green-500/15 text-green-300',
}

const selectClass =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

function SortHeader({
  label,
  sortKey,
  current,
  dir,
  onSort,
  align = 'left',
}: {
  label: string
  sortKey: EstimateSortKey
  current: EstimateSortKey
  dir: SortDir
  onSort: (key: EstimateSortKey) => void
  align?: 'left' | 'right'
}) {
  const active = current === sortKey
  return (
    <th
      className={`px-5 py-4 font-medium ${align === 'right' ? 'text-right' : ''}`}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 uppercase tracking-[0.18em] transition hover:text-gold-soft"
        onClick={() => onSort(sortKey)}
      >
        {label}
        {active ? (
          <span className="text-gold" aria-hidden>
            {dir === 'asc' ? '↑' : '↓'}
          </span>
        ) : null}
      </button>
    </th>
  )
}

export function HomeScreen() {
  const navigate = useNavigate()
  const estimates = useEstimatesStore((s) => s.estimates)
  const addEstimate = useEstimatesStore((s) => s.addEstimate)
  const duplicate = useEstimatesStore((s) => s.duplicate)
  const removeEstimate = useEstimatesStore((s) => s.removeEstimate)
  const updateEstimate = useEstimatesStore((s) => s.updateEstimate)
  const settings = useSettingsStore((s) => s.settings)
  const canCreate = useAuthStore((s) => s.hasPermission('createEstimates'))
  const canDelete = useAuthStore((s) => s.hasPermission('deleteJobs'))
  const canReports = useAuthStore((s) => s.hasPermission('viewReports'))
  const canFinishedQueues = useAuthStore((s) =>
    s.hasPermission('viewFinishedQueues'),
  )
  const canChangeStatus = useAuthStore((s) =>
    s.hasPermission('changeJobStatus'),
  )
  const canOpenAll = useAuthStore((s) => s.hasPermission('openAllEstimates'))
  const canEditDrafts = useAuthStore((s) =>
    s.hasPermission('editDraftEstimates'),
  )
  const activeRoleId = useAuthStore((s) => s.activeRoleId)

  const visibleEstimates = useMemo(() => {
    if (canOpenAll) return estimates
    if (canEditDrafts) {
      return estimates.filter((e) => e.status === 'draft')
    }
    return []
  }, [estimates, canOpenAll, canEditDrafts, activeRoleId])

  const [filters, setFilters] = useState<EstimateListFilters>(DEFAULT_LIST_FILTERS)
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({})
  const [showAddFinished, setShowAddFinished] = useState(false)

  const filtered = useMemo(
    () => filterAndSortEstimates(visibleEstimates, filters),
    [visibleEstimates, filters],
  )
  const stale = useMemo(
    () => (canFinishedQueues ? listStaleFollowUps(estimates) : []),
    [estimates, canFinishedQueues],
  )
  const dueExtended = useMemo(
    () => (canFinishedQueues ? listDueExtendedFollowUps(estimates) : []),
    [estimates, canFinishedQueues],
  )
  const finishedJobs = useMemo(
    () =>
      canFinishedQueues ? listFinishedJobs(estimates).slice(0, 10) : [],
    [estimates, canFinishedQueues],
  )
  const month = useMemo(() => currentMonthSummary(estimates), [estimates])

  const startNew = () => {
    if (!canCreate) return
    const estimate = createEstimate(settings)
    useEstimatesStore.getState().addEstimate(estimate)
    navigate(`/estimate/${estimate.id}`)
  }

  const toggleSort = (key: EstimateSortKey) => {
    setFilters((f) => {
      if (f.sortKey === key) {
        return { ...f, sortDir: f.sortDir === 'asc' ? 'desc' : 'asc' }
      }
      return {
        ...f,
        sortKey: key,
        sortDir: key === 'customer' || key === 'status' ? 'asc' : 'desc',
      }
    })
  }

  const markFollowedUp = (estimate: Estimate) => {
    const note = (followUpDrafts[estimate.id] ?? estimate.followUpNote ?? '').trim()
    updateEstimate(estimate.id, {
      lastFollowedUpAt: Date.now(),
      followUpNote: note,
    })
    setFollowUpDrafts((d) => {
      const next = { ...d }
      delete next[estimate.id]
      return next
    })
  }

  const markExtendedInquired = (estimate: Estimate) => {
    const ext = estimate.extendedFollowUp
    if (!ext) return
    updateEstimate(estimate.id, {
      extendedFollowUp: { ...ext, completedAt: Date.now() },
    })
  }

  const refreshDeferredPricing = (estimate: Estimate) => {
    const result = updateEstimatePricing(estimate, settings)
    updateEstimate(estimate.id, result.patch)
  }

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="tag">Every floor has a story</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream">
            Estimates
          </h1>
          <p className="mt-1 text-sm text-cream/50">
            {filtered.length === visibleEstimates.length
              ? `${visibleEstimates.length} saved estimate${visibleEstimates.length === 1 ? '' : 's'}`
              : `Showing ${filtered.length} of ${visibleEstimates.length}`}
            {month.accepted + month.done > 0 ? (
              <span className="ml-2 text-cream/40">
                · {month.label}: {formatMoney(month.acceptedRevenue)} accepted
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canReports ? (
            <Button variant="secondary" onClick={() => navigate('/reports')}>
              Reports
            </Button>
          ) : null}
          {canCreate ? (
            <Button onClick={startNew}>+ Start New Estimate</Button>
          ) : null}
        </div>
      </div>

      {stale.length > 0 ? (
        <section className="mb-6 rounded-[4px] border border-amber-500/25 bg-amber-500/5 p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-cream">
              Bid follow-up queue
            </h2>
            <p className="text-xs text-cream/50">
              Sent bids older than {FOLLOW_UP_STALE_DAYS} days without a follow-up
            </p>
          </div>
          <ul className="space-y-3">
            {stale.map((estimate) => (
              <li
                key={estimate.id}
                className="flex flex-col gap-3 rounded-[4px] border border-cream/10 bg-deep/80 p-4 sm:flex-row sm:items-end"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="font-display text-base font-semibold text-cream transition hover:text-gold"
                    onClick={() => navigate(`/estimate/${estimate.id}`)}
                  >
                    {estimate.customer.name || 'Untitled estimate'}
                  </button>
                  <p className="mt-0.5 text-xs text-cream/50">
                    Quoted {formatDate(estimate.dates.estimateDate)} ·{' '}
                    {followUpAgeDays(estimate)} day
                    {followUpAgeDays(estimate) === 1 ? '' : 's'} since last touch
                    {estimate.followUpNote ? (
                      <span className="text-cream/40">
                        {' '}
                        · Last note: {estimate.followUpNote}
                      </span>
                    ) : null}
                  </p>
                  <input
                    type="text"
                    placeholder="Follow-up note (optional)"
                    value={
                      followUpDrafts[estimate.id] ?? estimate.followUpNote ?? ''
                    }
                    onChange={(e) =>
                      setFollowUpDrafts((d) => ({
                        ...d,
                        [estimate.id]: e.target.value,
                      }))
                    }
                    className="mt-2 w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream placeholder:text-cream/30 outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
                  />
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/estimate/${estimate.id}`)}
                  >
                    Open
                  </Button>
                  <Button onClick={() => markFollowedUp(estimate)}>
                    Mark followed up
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dueExtended.length > 0 ? (
        <section className="mb-6 rounded-[4px] border border-violet-500/25 bg-violet-500/5 p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-cream">
              Extended follow-ups due
            </h2>
            <p className="text-xs text-cream/50">
              Inquire date has arrived — seasonal, deferred, or maintenance
            </p>
          </div>
          <ul className="space-y-3">
            {dueExtended.map((estimate) => {
              const ext = estimate.extendedFollowUp!
              return (
                <li
                  key={estimate.id}
                  className="flex flex-col gap-3 rounded-[4px] border border-cream/10 bg-deep/80 p-4 sm:flex-row sm:items-end"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="font-display text-base font-semibold text-cream transition hover:text-gold"
                        onClick={() => navigate(`/estimate/${estimate.id}`)}
                      >
                        {estimate.customer.name || 'Untitled estimate'}
                      </button>
                      <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-violet-300">
                        {ext.category}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-cream/70">
                      {ext.description || 'No description'}
                    </p>
                    <p className="mt-0.5 text-xs text-cream/50">
                      Inquire starting {formatDate(ext.inquireDate)}
                      {estimate.customer.phone
                        ? ` · ${estimate.customer.phone}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {ext.category === 'Deferred bid' ? (
                      <Button
                        variant="secondary"
                        onClick={() => refreshDeferredPricing(estimate)}
                        title="Pull current material and labor prices from Settings"
                      >
                        Update pricing
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/estimate/${estimate.id}`)}
                    >
                      Open
                    </Button>
                    <Button onClick={() => markExtendedInquired(estimate)}>
                      Mark inquired
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {visibleEstimates.length === 0 ? (
        <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep p-16 text-center">
          <p className="font-display text-xl font-semibold text-cream">
            No estimates yet
          </p>
          <p className="mt-1 text-sm text-cream/50">
            {canCreate
              ? 'Create your first bid to get started.'
              : 'No estimates you can open with this login.'}
          </p>
          {canCreate ? (
            <div className="mt-5 flex justify-center">
              <Button onClick={startNew}>+ Start New Estimate</Button>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            <input
              type="search"
              placeholder="Search customer, city, phone…"
              value={filters.query}
              onChange={(e) =>
                setFilters((f) => ({ ...f, query: e.target.value }))
              }
              className="min-w-[200px] flex-1 rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream placeholder:text-cream/30 outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
            />
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  status: e.target.value as EstimateListFilters['status'],
                }))
              }
              className={selectClass}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="deferred">Deferred</option>
              <option value="accepted">Accepted</option>
              <option value="done">Done</option>
              <option value="declined">Declined</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep p-10 text-center text-sm text-cream/50">
              No estimates match your filters.
            </div>
          ) : (
            <div className="max-h-[min(28rem,55vh)] overflow-auto rounded-[4px] border border-cream/10 bg-deep">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-cream/10 bg-deep text-[0.65rem] text-gold">
                  <tr>
                    <SortHeader
                      label="Customer"
                      sortKey="customer"
                      current={filters.sortKey}
                      dir={filters.sortDir}
                      onSort={toggleSort}
                    />
                    <SortHeader
                      label="Estimate Date"
                      sortKey="estimateDate"
                      current={filters.sortKey}
                      dir={filters.sortDir}
                      onSort={toggleSort}
                    />
                    <SortHeader
                      label="Status"
                      sortKey="status"
                      current={filters.sortKey}
                      dir={filters.sortDir}
                      onSort={toggleSort}
                    />
                    <SortHeader
                      label="Total"
                      sortKey="total"
                      current={filters.sortKey}
                      dir={filters.sortDir}
                      onSort={toggleSort}
                      align="right"
                    />
                    <th className="px-5 py-4 text-right font-medium uppercase tracking-[0.18em]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/5">
                  {filtered.map((estimate) => {
                    const totals = computeTotals(estimate)
                    const reminders = remindersForEstimate(estimate)
                    return (
                      <tr key={estimate.id} className="transition hover:bg-cream/5">
                        <td className="px-5 py-4">
                          <button
                            className="font-display text-base font-semibold text-cream transition hover:text-gold"
                            onClick={() => navigate(`/estimate/${estimate.id}`)}
                          >
                            {estimate.customer.name || 'Untitled estimate'}
                          </button>
                          {estimate.customer.city ? (
                            <div className="text-xs text-cream/40">
                              {estimate.customer.city}
                              {estimate.customer.state
                                ? `, ${estimate.customer.state}`
                                : ''}
                            </div>
                          ) : null}
                          {reminders.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {reminders.map((r) => (
                                <span
                                  key={r.kind}
                                  className={`rounded-full px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide ${reminderStyles[r.kind]}`}
                                >
                                  {r.label}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-5 py-4 text-cream/60">
                          {formatDate(estimate.dates.estimateDate)}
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
                            <Button
                              variant="ghost"
                              onClick={() =>
                                navigate(`/estimate/${estimate.id}`)
                              }
                            >
                              Open
                            </Button>
                            {canCreate ? (
                              <Button
                                variant="ghost"
                                onClick={() => {
                                  const copy = duplicate(estimate.id)
                                  if (copy) navigate(`/estimate/${copy.id}`)
                                }}
                              >
                                Duplicate
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <Button
                                variant="ghost"
                                className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      'Delete this estimate? This cannot be undone.',
                                    )
                                  ) {
                                    removeEstimate(estimate.id)
                                  }
                                }}
                              >
                                Delete
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {canFinishedQueues ? (
      <section className="mt-6 rounded-[4px] border border-emerald-500/25 bg-emerald-500/5 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-cream">
                Finished jobs
              </h2>
              <p className="mt-0.5 text-xs text-cream/50">
                Locked when marked done — schedule follow-ups and add future
                notes
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => setShowAddFinished(true)}
            >
              + Add finished job
            </Button>
          </div>
          {finishedJobs.length === 0 ? (
            <p className="rounded-[4px] border border-dashed border-cream/15 bg-deep/50 px-4 py-8 text-center text-sm text-cream/45">
              No finished jobs yet. Add a historical job to track maintenance
              follow-ups.
            </p>
          ) : (
          <ul className="space-y-3">
            {finishedJobs.map((estimate) => {
              const totals = computeTotals(estimate)
              const ext = estimate.extendedFollowUp
              const hasMaintenance =
                ext?.category === 'Maintenance' && Boolean(ext.inquireDate)
              const kind = hasMaintenance
                ? maintenanceFollowUpKind(estimate)
                : 'Re-oil'
              const inquireDate = hasMaintenance
                ? ext!.inquireDate
                : suggestedMaintenanceInquireDate(estimate, kind)

              const saveMaintenance = (
                nextKind: MaintenanceFollowUpKind,
                nextDate: string,
              ) => {
                updateEstimate(estimate.id, {
                  status: 'done',
                  extendedFollowUp: maintenanceFollowUpFromFinishedJob(
                    estimate,
                    nextKind,
                    nextDate,
                  ),
                })
              }

              return (
                <li
                  key={estimate.id}
                  className="flex flex-col gap-3 rounded-[4px] border border-cream/10 bg-deep/80 p-4 sm:flex-row sm:items-end"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="font-display text-base font-semibold text-cream transition hover:text-gold"
                        onClick={() => navigate(`/estimate/${estimate.id}`)}
                      >
                        {estimate.customer.name || 'Untitled estimate'}
                      </button>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide ${statusStyles[estimate.status]}`}
                      >
                        {statusBadgeLabel(estimate)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-cream/50">
                      {estimate.job.jobType || 'Job'}
                      {estimate.customer.city
                        ? ` · ${estimate.customer.city}`
                        : ''}
                      {estimate.dates.completionDate
                        ? ` · Completed ${formatDate(estimate.dates.completionDate)}`
                        : ''}
                      {hasMaintenance ? (
                        <span className="text-emerald-400/80">
                          {' '}
                          · {kind} inquire {formatDate(ext!.inquireDate)}
                        </span>
                      ) : null}
                    </p>
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div>
                        <label className="mb-1 block text-[0.6rem] uppercase tracking-[0.14em] text-cream/40">
                          Follow-up
                        </label>
                        <select
                          value={kind}
                          className={selectClass}
                          onChange={(e) => {
                            const nextKind = e.target
                              .value as MaintenanceFollowUpKind
                            const nextDate = hasMaintenance
                              ? inquireDate
                              : suggestedMaintenanceInquireDate(
                                  estimate,
                                  nextKind,
                                )
                            saveMaintenance(nextKind, nextDate)
                          }}
                        >
                          {MAINTENANCE_FOLLOW_UP_KINDS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[0.6rem] uppercase tracking-[0.14em] text-cream/40">
                          Inquire date
                        </label>
                        <input
                          type="date"
                          value={inquireDate}
                          onChange={(e) => {
                            const nextDate = e.target.value
                            if (!nextDate) {
                              updateEstimate(estimate.id, {
                                extendedFollowUp: undefined,
                              })
                              return
                            }
                            saveMaintenance(kind, nextDate)
                          }}
                          className={selectClass}
                        />
                      </div>
                      {!hasMaintenance ? (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            saveMaintenance(
                              kind,
                              suggestedMaintenanceInquireDate(estimate, kind),
                            )
                          }
                        >
                          Schedule
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          className="text-red-400"
                          onClick={() =>
                            updateEstimate(estimate.id, {
                              extendedFollowUp: undefined,
                            })
                          }
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                    <div className="mt-3">
                      <label
                        htmlFor={`future-notes-${estimate.id}`}
                        className="mb-1 block text-[0.6rem] uppercase tracking-[0.14em] text-cream/40"
                      >
                        Future notes
                      </label>
                      <textarea
                        id={`future-notes-${estimate.id}`}
                        rows={2}
                        placeholder="Reminders for the next visit…"
                        value={estimate.futureNotes ?? ''}
                        onChange={(e) =>
                          updateEstimate(estimate.id, {
                            futureNotes: e.target.value,
                          })
                        }
                        className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream placeholder:text-cream/30 outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span className="font-semibold text-gold">
                      {formatMoney(totals.grandTotal)}
                    </span>
                    {canChangeStatus && estimate.status !== 'done' ? (
                      <Button
                        onClick={() =>
                          updateEstimate(estimate.id, { status: 'done' })
                        }
                      >
                        Mark done
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/estimate/${estimate.id}`)}
                    >
                      Open
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          )}
        </section>
      ) : null}

      {showAddFinished && canFinishedQueues ? (
        <AddFinishedJobModal
          settings={settings}
          onClose={() => setShowAddFinished(false)}
          onSave={(input) => {
            const job = createFinishedJob(input, settings)
            addEstimate(job)
            setShowAddFinished(false)
          }}
        />
      ) : null}
    </div>
  )
}
