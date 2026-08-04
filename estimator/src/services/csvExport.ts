import type { Estimate } from '../types/estimate'
import { isWonStatus } from '../types/estimate'
import type { MaterialDef } from '../types/settings'
import { computeTotals, formatMoney } from './calc'
import { slugify, todayIso } from '../utils/date'
import type {
  JobTypeRow,
  MaterialSpendRow,
  SupplierSpendRow,
  TaxSummary,
} from './reportAnalytics'

function csvEscape(value: string | number): string {
  const s = String(value ?? '')
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function downloadText(filename: string, body: string, mime: string): void {
  const blob = new Blob([body], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function estimatesToCsv(estimates: Estimate[]): string {
  const header = [
    'id',
    'customer',
    'city',
    'state',
    'phone',
    'email',
    'status',
    'jobType',
    'estimateDate',
    'startDate',
    'completionDate',
    'squareFeet',
    'laborHours',
    'laborTotal',
    'materialsTotal',
    'taxAmount',
    'grandTotal',
    'updatedAt',
  ]
  const rows = estimates.map((e) => {
    const t = computeTotals(e)
    return [
      e.id,
      e.customer.name,
      e.customer.city,
      e.customer.state,
      e.customer.phone,
      e.customer.email,
      e.status,
      e.job.jobType,
      e.dates.estimateDate,
      e.dates.startDate,
      e.dates.completionDate,
      t.jobSquareFeet,
      t.laborHours,
      t.laborTotal,
      t.materialsTotal,
      t.taxAmount,
      t.grandTotal,
      new Date(e.updatedAt).toISOString(),
    ]
      .map(csvEscape)
      .join(',')
  })
  return [header.join(','), ...rows].join('\r\n')
}

export function catalogToCsv(catalog: MaterialDef[]): string {
  const header = [
    'id',
    'name',
    'category',
    'supplier',
    'unit',
    'unitPrice',
    'coverageSqFt',
    'coats',
    'widthIn',
    'species',
    'grade',
  ]
  const rows = catalog.map((m) =>
    [
      m.id,
      m.name,
      m.category,
      m.supplier,
      m.unit,
      m.unitPrice,
      m.coverageSqFt,
      m.coats,
      m.widthIn,
      m.species ?? '',
      m.grade ?? '',
    ]
      .map(csvEscape)
      .join(','),
  )
  return [header.join(','), ...rows].join('\r\n')
}

export function taxSummaryToCsv(summary: TaxSummary, periodLabel: string): string {
  const rows = [
    ['period', periodLabel],
    ['acceptedJobs', summary.acceptedJobs],
    ['laborTotal', summary.laborTotal],
    ['materialsTotal', summary.materialsTotal],
    ['tripFee', summary.tripFee],
    ['markupAmount', summary.markupAmount],
    ['taxAmount', summary.taxAmount],
    ['grandTotal', summary.grandTotal],
  ]
  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n')
}

export function jobTypeRowsToCsv(rows: JobTypeRow[]): string {
  const header = [
    'jobType',
    'bids',
    'accepted',
    'declined',
    'winRate',
    'revenue',
    'hours',
  ]
  const body = rows.map((r) =>
    [
      r.jobType,
      r.bids,
      r.accepted,
      r.declined,
      r.winRate,
      r.revenue,
      r.hours,
    ]
      .map(csvEscape)
      .join(','),
  )
  return [header.join(','), ...body].join('\r\n')
}

export function supplierSpendToCsv(rows: SupplierSpendRow[]): string {
  const header = ['supplier', 'lineCount', 'cost']
  const body = rows.map((r) =>
    [r.supplier, r.lineCount, r.cost].map(csvEscape).join(','),
  )
  return [header.join(','), ...body].join('\r\n')
}

export function topMaterialsToCsv(rows: MaterialSpendRow[]): string {
  const header = ['name', 'category', 'supplier', 'quantity', 'cost']
  const body = rows.map((r) =>
    [r.name, r.category, r.supplier, r.quantity, r.cost]
      .map(csvEscape)
      .join(','),
  )
  return [header.join(','), ...body].join('\r\n')
}

export function downloadEstimatesCsv(estimates: Estimate[]): void {
  downloadText(
    `estimates-${todayIso()}.csv`,
    estimatesToCsv(estimates),
    'text/csv;charset=utf-8',
  )
}

export function downloadCatalogCsv(catalog: MaterialDef[]): void {
  downloadText(
    `catalog-${todayIso()}.csv`,
    catalogToCsv(catalog),
    'text/csv;charset=utf-8',
  )
}

export function downloadTaxSummaryCsv(
  summary: TaxSummary,
  periodLabel: string,
): void {
  downloadText(
    `tax-summary-${todayIso()}.csv`,
    taxSummaryToCsv(summary, periodLabel),
    'text/csv;charset=utf-8',
  )
}

export function downloadJobTypeCsv(rows: JobTypeRow[]): void {
  downloadText(
    `job-types-${todayIso()}.csv`,
    jobTypeRowsToCsv(rows),
    'text/csv;charset=utf-8',
  )
}

export function downloadSupplierSpendCsv(rows: SupplierSpendRow[]): void {
  downloadText(
    `suppliers-${todayIso()}.csv`,
    supplierSpendToCsv(rows),
    'text/csv;charset=utf-8',
  )
}

export function downloadTopMaterialsCsv(rows: MaterialSpendRow[]): void {
  downloadText(
    `materials-spend-${todayIso()}.csv`,
    topMaterialsToCsv(rows),
    'text/csv;charset=utf-8',
  )
}

export interface MonthlySummary {
  /** yyyy-mm */
  monthKey: string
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

function monthKeyFromIso(iso: string, fallbackMs: number): string {
  if (iso && /^\d{4}-\d{2}/.test(iso)) return iso.slice(0, 7)
  const d = new Date(fallbackMs)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

/** Summarize estimates by estimate-date month (fallback: updatedAt). */
export function buildMonthlySummaries(estimates: Estimate[]): MonthlySummary[] {
  const map = new Map<string, MonthlySummary>()

  for (const e of estimates) {
    const key = monthKeyFromIso(e.dates.estimateDate, e.updatedAt)
    let row = map.get(key)
    if (!row) {
      row = {
        monthKey: key,
        label: monthLabel(key),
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
      map.set(key, row)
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

  return [...map.values()].sort((a, b) => b.monthKey.localeCompare(a.monthKey))
}

export function currentMonthSummary(
  estimates: Estimate[],
  now = new Date(),
): MonthlySummary {
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  return (
    buildMonthlySummaries(estimates).find((s) => s.monthKey === key) ?? {
      monthKey: key,
      label: monthLabel(key),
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
  )
}

export { formatMoney, slugify }
