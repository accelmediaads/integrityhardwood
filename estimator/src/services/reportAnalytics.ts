import type { Estimate, EstimateStatus } from '../types/estimate'
import { isWonStatus } from '../types/estimate'
import {
  computeTotals,
  materialLineCost,
  materialQuantity,
  materialSquareFeetForLine,
  round2,
  roundMoney,
  totalStairRises,
} from './calc'
import {
  followUpAgeDays,
  isExtendedFollowUpDue,
  listStaleFollowUps,
} from './followUp'
import {
  filterEstimatesByRange,
  reportDateIso,
  type ReportDateRange,
} from './reportPeriod'
import { daysBetween, parseIsoDate, todayIso } from '../utils/date'

export interface PipelineBucket {
  status: EstimateStatus | 'awaiting_signature'
  label: string
  count: number
  value: number
}

export interface JobTypeRow {
  jobType: string
  bids: number
  accepted: number
  declined: number
  winRate: number
  revenue: number
  hours: number
}

export interface MixRow {
  label: string
  jobs: number
  squareFeet: number
  revenue: number
}

export interface SupplierSpendRow {
  supplier: string
  lineCount: number
  cost: number
}

export interface MaterialSpendRow {
  name: string
  category: string
  supplier: string
  quantity: number
  cost: number
}

export interface FollowUpAging {
  staleBids: number
  overdueInquire: number
  oldestStaleDays: number
}

export interface SalesMetrics {
  avgBidSize: number
  avgAcceptedSize: number
  avgDaysToDecision: number
  decisionsCounted: number
  avgAcceptanceLagDays: number
  acceptanceLagCounted: number
}

export interface LaborMaterialsSplit {
  laborTotal: number
  materialsTotal: number
  tripFee: number
  taxAmount: number
  markupAmount: number
  grandTotal: number
  laborHours: number
  effectivePerHour: number
  materialsShare: number
  laborShare: number
}

export interface AreaMix {
  floorSquareFeet: number
  stairRises: number
  jobsWithStairs: number
  jobsAccepted: number
}

export interface WasteImpact {
  materialsWithWaste: number
  materialsWithoutWaste: number
  wasteCost: number
  wastePercentOfMaterials: number
}

export interface SchedulePeriod {
  starting: number
  completing: number
  hoursStarting: number
  hoursCompleting: number
}

export interface PeriodComparison {
  current: { label: string; revenue: number; hours: number; winRate: number; accepted: number }
  prior: { label: string; revenue: number; hours: number; winRate: number; accepted: number }
  revenueDelta: number
  revenueDeltaPct: number | null
  hoursDelta: number
  winRateDelta: number
}

export interface TaxSummary {
  laborTotal: number
  materialsTotal: number
  tripFee: number
  markupAmount: number
  taxAmount: number
  grandTotal: number
  acceptedJobs: number
}

function accepted(estimates: Estimate[]): Estimate[] {
  return estimates.filter((e) => isWonStatus(e.status))
}

function money(n: number): number {
  return roundMoney(n)
}

/** Pipeline open work — typically all estimates (not period-filtered), or filtered set. */
export function buildPipeline(estimates: Estimate[]): PipelineBucket[] {
  const buckets: Record<string, PipelineBucket> = {
    draft: { status: 'draft', label: 'Draft', count: 0, value: 0 },
    sent: { status: 'sent', label: 'Sent', count: 0, value: 0 },
    awaiting_signature: {
      status: 'awaiting_signature',
      label: 'Awaiting signature',
      count: 0,
      value: 0,
    },
    deferred: { status: 'deferred', label: 'Deferred', count: 0, value: 0 },
    accepted: { status: 'accepted', label: 'Accepted', count: 0, value: 0 },
    done: { status: 'done', label: 'Done', count: 0, value: 0 },
    declined: { status: 'declined', label: 'Declined', count: 0, value: 0 },
  }

  for (const e of estimates) {
    const value = money(computeTotals(e).grandTotal)
    const awaiting = Boolean(
      e.acceptance?.sentForSignatureAt && !e.acceptance?.completedAt,
    )
    if (awaiting && (e.status === 'sent' || e.status === 'draft')) {
      buckets.awaiting_signature.count += 1
      buckets.awaiting_signature.value += value
      continue
    }
    const b = buckets[e.status]
    if (!b) continue
    b.count += 1
    b.value += value
  }

  return Object.values(buckets).filter((b) => b.count > 0 || b.status === 'sent')
}

export function buildJobTypeRows(estimates: Estimate[]): JobTypeRow[] {
  const map = new Map<string, JobTypeRow>()
  for (const e of estimates) {
    const key = e.job.jobType.trim() || 'Unspecified'
    let row = map.get(key)
    if (!row) {
      row = {
        jobType: key,
        bids: 0,
        accepted: 0,
        declined: 0,
        winRate: 0,
        revenue: 0,
        hours: 0,
      }
      map.set(key, row)
    }
    row.bids += 1
    if (isWonStatus(e.status)) {
      const t = computeTotals(e)
      row.accepted += 1
      row.revenue += money(t.grandTotal)
      row.hours += t.laborHours
    } else if (e.status === 'declined') {
      row.declined += 1
    }
  }
  for (const row of map.values()) {
    const decided = row.accepted + row.declined
    row.winRate = decided > 0 ? row.accepted / decided : 0
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue || b.bids - a.bids)
}

export function buildFloorTypeMix(estimates: Estimate[]): MixRow[] {
  const map = new Map<string, MixRow>()
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    const fromLumber = e.materials
      .filter((m) => m.category === 'lumber' && !m.stairAuto)
      .map((m) => {
        const bits = [m.name]
        if (m.widthIn > 0) bits.push(`${m.widthIn}"`)
        return bits.join(' · ')
      })
    const labels =
      fromLumber.length > 0
        ? fromLumber
        : [e.job.floorType.trim() || 'Unspecified floor']
    for (const label of labels) {
      let row = map.get(label)
      if (!row) {
        row = { label, jobs: 0, squareFeet: 0, revenue: 0 }
        map.set(label, row)
      }
      row.jobs += 1
      row.squareFeet += t.jobSquareFeet
      row.revenue += money(t.grandTotal / labels.length)
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue)
}

export function buildSpeciesMix(estimates: Estimate[]): MixRow[] {
  const map = new Map<string, MixRow>()
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    const speciesSet = new Set<string>()
    for (const m of e.materials) {
      if (m.category !== 'lumber' || m.stairAuto) continue
      const name = m.name.trim()
      // Prefer species-like leading token from display name.
      const species =
        name.split(/\s+[·(]/)[0]?.trim() ||
        name ||
        'Unspecified'
      speciesSet.add(species)
    }
    if (speciesSet.size === 0) {
      const ft = e.job.floorType.trim() || 'Unspecified'
      speciesSet.add(ft)
    }
    const labels = [...speciesSet]
    for (const label of labels) {
      let row = map.get(label)
      if (!row) {
        row = { label, jobs: 0, squareFeet: 0, revenue: 0 }
        map.set(label, row)
      }
      row.jobs += 1
      row.squareFeet += t.jobSquareFeet
      row.revenue += money(t.grandTotal / labels.length)
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue)
}

export function buildAreaMix(estimates: Estimate[]): AreaMix {
  const mix: AreaMix = {
    floorSquareFeet: 0,
    stairRises: 0,
    jobsWithStairs: 0,
    jobsAccepted: 0,
  }
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    const rises = totalStairRises(e.areas)
    mix.jobsAccepted += 1
    mix.floorSquareFeet += t.jobSquareFeet
    mix.stairRises += rises
    if (rises > 0) mix.jobsWithStairs += 1
  }
  mix.floorSquareFeet = round2(mix.floorSquareFeet)
  return mix
}

export function buildLaborMaterialsSplit(estimates: Estimate[]): LaborMaterialsSplit {
  let laborTotal = 0
  let materialsTotal = 0
  let tripFee = 0
  let taxAmount = 0
  let markupAmount = 0
  let grandTotal = 0
  let laborHours = 0
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    laborTotal += t.laborTotal
    materialsTotal += t.materialsTotal
    tripFee += t.tripFee
    taxAmount += t.taxAmount
    markupAmount += t.markupAmount
    grandTotal += t.grandTotal
    laborHours += t.laborHours
  }
  laborTotal = money(laborTotal)
  materialsTotal = money(materialsTotal)
  tripFee = money(tripFee)
  taxAmount = money(taxAmount)
  markupAmount = money(markupAmount)
  grandTotal = money(grandTotal)
  laborHours = round2(laborHours)
  const base = laborTotal + materialsTotal
  return {
    laborTotal,
    materialsTotal,
    tripFee,
    taxAmount,
    markupAmount,
    grandTotal,
    laborHours,
    effectivePerHour: laborHours > 0 ? money(grandTotal / laborHours) : 0,
    laborShare: base > 0 ? laborTotal / base : 0,
    materialsShare: base > 0 ? materialsTotal / base : 0,
  }
}

export function buildTaxSummary(estimates: Estimate[]): TaxSummary {
  const split = buildLaborMaterialsSplit(estimates)
  return {
    laborTotal: split.laborTotal,
    materialsTotal: split.materialsTotal,
    tripFee: split.tripFee,
    markupAmount: split.markupAmount,
    taxAmount: split.taxAmount,
    grandTotal: split.grandTotal,
    acceptedJobs: accepted(estimates).length,
  }
}

export function buildSupplierSpend(estimates: Estimate[]): SupplierSpendRow[] {
  const map = new Map<string, SupplierSpendRow>()
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    for (const line of e.materials) {
      const supplier = line.supplier.trim() || 'Unspecified'
      const sqft = materialSquareFeetForLine(
        line,
        e.areas,
        t.jobSquareFeet,
        t.installSquareFeet,
        t.patchSquareFeet,
        { defaultJobType: e.job.jobType },
      )
      const cost = materialLineCost(line, sqft, e.wasteFactor)
      let row = map.get(supplier)
      if (!row) {
        row = { supplier, lineCount: 0, cost: 0 }
        map.set(supplier, row)
      }
      row.lineCount += 1
      row.cost += cost
    }
  }
  return [...map.values()]
    .map((r) => ({ ...r, cost: money(r.cost) }))
    .sort((a, b) => b.cost - a.cost)
}

export function buildTopMaterials(
  estimates: Estimate[],
  limit = 15,
): MaterialSpendRow[] {
  const map = new Map<string, MaterialSpendRow>()
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    for (const line of e.materials) {
      const key = `${line.name}|${line.category}|${line.supplier}`
      const sqft = materialSquareFeetForLine(
        line,
        e.areas,
        t.jobSquareFeet,
        t.installSquareFeet,
        t.patchSquareFeet,
        { defaultJobType: e.job.jobType },
      )
      const qty = materialQuantity(line, sqft, e.wasteFactor)
      const cost = materialLineCost(line, sqft, e.wasteFactor)
      let row = map.get(key)
      if (!row) {
        row = {
          name: line.name || 'Material',
          category: line.category,
          supplier: line.supplier.trim() || 'Unspecified',
          quantity: 0,
          cost: 0,
        }
        map.set(key, row)
      }
      row.quantity += qty
      row.cost += cost
    }
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      quantity: round2(r.quantity),
      cost: money(r.cost),
    }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, limit)
}

export function buildWasteImpact(estimates: Estimate[]): WasteImpact {
  let withWaste = 0
  let without = 0
  for (const e of accepted(estimates)) {
    const t = computeTotals(e)
    for (const line of e.materials) {
      const sqft = materialSquareFeetForLine(
        line,
        e.areas,
        t.jobSquareFeet,
        t.installSquareFeet,
        t.patchSquareFeet,
        { defaultJobType: e.job.jobType },
      )
      withWaste += materialLineCost(line, sqft, e.wasteFactor)
      without += materialLineCost(line, sqft, 0)
    }
  }
  withWaste = money(withWaste)
  without = money(without)
  const wasteCost = money(withWaste - without)
  return {
    materialsWithWaste: withWaste,
    materialsWithoutWaste: without,
    wasteCost,
    wastePercentOfMaterials: withWaste > 0 ? wasteCost / withWaste : 0,
  }
}

function decisionDays(estimate: Estimate): number | null {
  if (!isWonStatus(estimate.status) && estimate.status !== 'declined') {
    return null
  }
  const startIso = reportDateIso(estimate)
  const endIso =
    isWonStatus(estimate.status) && estimate.acceptance?.completedAt
      ? todayIso(new Date(estimate.acceptance.completedAt))
      : todayIso(new Date(estimate.updatedAt))
  const start = parseIsoDate(startIso)
  if (!start) return null
  return daysBetween(start, endIso)
}

function acceptanceLagDays(estimate: Estimate): number | null {
  if (!isWonStatus(estimate.status)) return null
  const sentAt = estimate.acceptance?.sentForSignatureAt
  const doneAt = estimate.acceptance?.completedAt
  if (!sentAt || !doneAt) return null
  const start = todayIso(new Date(sentAt))
  const end = todayIso(new Date(doneAt))
  const from = parseIsoDate(start)
  if (!from) return null
  return daysBetween(from, end)
}

export function buildSalesMetrics(estimates: Estimate[]): SalesMetrics {
  let bidSum = 0
  let acceptedSum = 0
  let acceptedCount = 0
  let decisionSum = 0
  let decisionsCounted = 0
  let lagSum = 0
  let acceptanceLagCounted = 0

  for (const e of estimates) {
    const total = computeTotals(e).grandTotal
    bidSum += total
    if (isWonStatus(e.status)) {
      acceptedSum += total
      acceptedCount += 1
    }
    const days = decisionDays(e)
    if (days != null && days >= 0) {
      decisionSum += days
      decisionsCounted += 1
    }
    const lag = acceptanceLagDays(e)
    if (lag != null && lag >= 0) {
      lagSum += lag
      acceptanceLagCounted += 1
    }
  }

  const n = estimates.length
  return {
    avgBidSize: n > 0 ? money(bidSum / n) : 0,
    avgAcceptedSize: acceptedCount > 0 ? money(acceptedSum / acceptedCount) : 0,
    avgDaysToDecision:
      decisionsCounted > 0 ? round2(decisionSum / decisionsCounted) : 0,
    decisionsCounted,
    avgAcceptanceLagDays:
      acceptanceLagCounted > 0 ? round2(lagSum / acceptanceLagCounted) : 0,
    acceptanceLagCounted,
  }
}

export function buildFollowUpAging(
  estimates: Estimate[],
  now = new Date(),
): FollowUpAging {
  const stale = listStaleFollowUps(estimates, now.getTime())
  let overdueInquire = 0
  for (const e of estimates) {
    if (isExtendedFollowUpDue(e, now)) overdueInquire += 1
  }
  const oldestStaleDays =
    stale.length > 0
      ? Math.max(...stale.map((e) => followUpAgeDays(e, now.getTime())))
      : 0
  return {
    staleBids: stale.length,
    overdueInquire,
    oldestStaleDays,
  }
}

/** Jobs whose start or completion date falls in the range (or any if null). */
export function buildSchedulePeriod(
  estimates: Estimate[],
  range: ReportDateRange | null,
): SchedulePeriod {
  const inRange = (iso: string) => {
    if (!iso) return false
    if (!range) return true
    return iso >= range.startIso && iso <= range.endIso
  }
  let starting = 0
  let completing = 0
  let hoursStarting = 0
  let hoursCompleting = 0
  for (const e of estimates) {
    if (e.status === 'declined' || e.status === 'draft') continue
    const hours = computeTotals(e).laborHours
    if (inRange(e.dates.startDate)) {
      starting += 1
      hoursStarting += hours
    }
    if (inRange(e.dates.completionDate)) {
      completing += 1
      hoursCompleting += hours
    }
  }
  return {
    starting,
    completing,
    hoursStarting: round2(hoursStarting),
    hoursCompleting: round2(hoursCompleting),
  }
}

export function buildPeriodComparison(
  allEstimates: Estimate[],
  currentRange: ReportDateRange | null,
  priorRange: ReportDateRange | null,
  currentLabel: string,
): PeriodComparison | null {
  if (!priorRange) return null
  const currentEst = filterEstimatesByRange(allEstimates, currentRange)
  const priorEst = filterEstimatesByRange(allEstimates, priorRange)

  const summarize = (list: Estimate[], label: string) => {
    let revenue = 0
    let hours = 0
    let accepted = 0
    let declined = 0
    for (const e of list) {
      if (isWonStatus(e.status)) {
        const t = computeTotals(e)
        revenue += t.grandTotal
        hours += t.laborHours
        accepted += 1
      } else if (e.status === 'declined') {
        declined += 1
      }
    }
    const decided = accepted + declined
    return {
      label,
      revenue: money(revenue),
      hours: round2(hours),
      winRate: decided > 0 ? accepted / decided : 0,
      accepted,
    }
  }

  const current = summarize(currentEst, currentLabel)
  const prior = summarize(priorEst, priorRange.label)
  const revenueDelta = money(current.revenue - prior.revenue)
  return {
    current,
    prior,
    revenueDelta,
    revenueDeltaPct:
      prior.revenue > 0 ? revenueDelta / prior.revenue : null,
    hoursDelta: round2(current.hours - prior.hours),
    winRateDelta: current.winRate - prior.winRate,
  }
}
