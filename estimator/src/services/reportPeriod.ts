import type { Estimate } from '../types/estimate'
import { isWonStatus } from '../types/estimate'
import { parseIsoDate, todayIso } from '../utils/date'
import { computeTotals } from './calc'

export type ReportPeriodMode =
  | 'custom'
  | 'month'
  | 'year'
  | 'fiscalQuarter'
  | 'all'

export type FiscalQuarter = 1 | 2 | 3 | 4

/** Inclusive yyyy-mm-dd range for report filtering. */
export interface ReportDateRange {
  startIso: string
  endIso: string
  label: string
}

export interface PeriodSummary {
  key: string
  label: string
  totalEstimates: number
  sent: number
  deferred: number
  accepted: number
  done: number
  declined: number
  draft: number
  acceptedRevenue: number
  acceptedHours: number
  winRate: number
}

/** Estimate date used for reporting (fallback: updatedAt calendar day). */
export function reportDateIso(estimate: Estimate): string {
  const iso = estimate.dates.estimateDate
  if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) return iso.slice(0, 10)
  return todayIso(new Date(estimate.updatedAt))
}

export function monthRange(monthKey: string): ReportDateRange {
  const [y, m] = monthKey.split('-').map(Number)
  const start = new Date(y, m - 1, 1)
  const end = new Date(y, m, 0)
  return {
    startIso: todayIso(start),
    endIso: todayIso(end),
    label: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  }
}

export function yearRange(yearKey: string): ReportDateRange {
  return {
    startIso: `${yearKey}-01-01`,
    endIso: `${yearKey}-12-31`,
    label: yearKey,
  }
}

const QUARTER_MONTHS: Record<
  FiscalQuarter,
  { startMonth: number; endMonth: number; short: string }
> = {
  1: { startMonth: 0, endMonth: 2, short: 'Jan–Mar' },
  2: { startMonth: 3, endMonth: 5, short: 'Apr–Jun' },
  3: { startMonth: 6, endMonth: 8, short: 'Jul–Sep' },
  4: { startMonth: 9, endMonth: 11, short: 'Oct–Dec' },
}

/** Calendar fiscal quarters (Q1 = Jan–Mar). */
export function fiscalQuarterRange(
  year: number,
  quarter: FiscalQuarter,
): ReportDateRange {
  const q = QUARTER_MONTHS[quarter]
  const start = new Date(year, q.startMonth, 1)
  const end = new Date(year, q.endMonth + 1, 0)
  return {
    startIso: todayIso(start),
    endIso: todayIso(end),
    label: `Q${quarter} ${year} (${q.short})`,
  }
}

export function customRange(fromIso: string, toIso: string): ReportDateRange {
  const start = fromIso <= toIso ? fromIso : toIso
  const end = fromIso <= toIso ? toIso : fromIso
  return {
    startIso: start,
    endIso: end,
    label:
      start && end
        ? `${formatShort(start)} – ${formatShort(end)}`
        : 'Custom range',
  }
}

function formatShort(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function currentFiscalQuarter(now = new Date()): {
  year: number
  quarter: FiscalQuarter
} {
  const month = now.getMonth()
  const quarter = (Math.floor(month / 3) + 1) as FiscalQuarter
  return { year: now.getFullYear(), quarter }
}

export function shiftFiscalQuarter(
  year: number,
  quarter: FiscalQuarter,
  delta: number,
): { year: number; quarter: FiscalQuarter } {
  const index = year * 4 + (quarter - 1) + delta
  const nextYear = Math.floor(index / 4)
  const nextQuarter = ((index % 4) + 4) % 4
  return { year: nextYear, quarter: (nextQuarter + 1) as FiscalQuarter }
}

/** Previous calendar month key (yyyy-mm). */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Prior period of equal length for comparison.
 * Returns null for "all time".
 */
export function priorReportRange(
  mode: ReportPeriodMode,
  current: ReportDateRange | null,
  opts: {
    monthKey: string
    yearKey: string
    fq: { year: number; quarter: FiscalQuarter }
  },
): ReportDateRange | null {
  if (mode === 'all' || !current) return null
  if (mode === 'month') {
    return monthRange(shiftMonthKey(opts.monthKey, -1))
  }
  if (mode === 'year') {
    return yearRange(String(Number(opts.yearKey) - 1))
  }
  if (mode === 'fiscalQuarter') {
    const prev = shiftFiscalQuarter(opts.fq.year, opts.fq.quarter, -1)
    return fiscalQuarterRange(prev.year, prev.quarter)
  }
  // Custom: same span, shifted back
  const start = parseIsoDate(current.startIso)
  const end = parseIsoDate(current.endIso)
  if (!start || !end) return null
  const days =
    Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1
  const priorEnd = new Date(start)
  priorEnd.setDate(priorEnd.getDate() - 1)
  const priorStart = new Date(priorEnd)
  priorStart.setDate(priorStart.getDate() - (days - 1))
  return customRange(todayIso(priorStart), todayIso(priorEnd))
}

export function filterEstimatesByRange(
  estimates: Estimate[],
  range: ReportDateRange | null,
): Estimate[] {
  if (!range) return estimates
  return estimates.filter((e) => {
    const day = reportDateIso(e)
    return day >= range.startIso && day <= range.endIso
  })
}

export function emptyPeriodSummary(key: string, label: string): PeriodSummary {
  return {
    key,
    label,
    totalEstimates: 0,
    sent: 0,
    deferred: 0,
    accepted: 0,
    done: 0,
    declined: 0,
    draft: 0,
    acceptedRevenue: 0,
    acceptedHours: 0,
    winRate: 0,
  }
}

export function summarizeEstimates(
  estimates: Estimate[],
  key: string,
  label: string,
): PeriodSummary {
  const row = emptyPeriodSummary(key, label)
  for (const e of estimates) {
    row.totalEstimates += 1
    row[e.status] += 1
    if (isWonStatus(e.status)) {
      const t = computeTotals(e)
      row.acceptedRevenue += t.grandTotal
      row.acceptedHours += t.laborHours
    }
  }
  const won = row.accepted + row.done
  const decided = won + row.declined
  row.winRate = decided > 0 ? won / decided : 0
  return row
}

/** Monthly rows for estimates already filtered to a period (newest first). */
export function buildPeriodMonthlyRows(estimates: Estimate[]): PeriodSummary[] {
  const map = new Map<string, PeriodSummary>()

  for (const e of estimates) {
    const day = reportDateIso(e)
    const monthKey = day.slice(0, 7)
    let row = map.get(monthKey)
    if (!row) {
      const [y, m] = monthKey.split('-').map(Number)
      const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      })
      row = emptyPeriodSummary(monthKey, label)
      map.set(monthKey, row)
    }
    row.totalEstimates += 1
    row[e.status] += 1
    if (isWonStatus(e.status)) {
      const t = computeTotals(e)
      row.acceptedRevenue += t.grandTotal
      row.acceptedHours += t.laborHours
    }
  }

  for (const row of map.values()) {
    const won = row.accepted + row.done
    const decided = won + row.declined
    row.winRate = decided > 0 ? won / decided : 0
  }

  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key))
}
