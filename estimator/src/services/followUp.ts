import type { Estimate, ExtendedFollowUp } from '../types/estimate'
import { daysBetween, daysSince, formatDate, todayIso } from '../utils/date'

/** Days after send (or last follow-up) before a bid is considered stale. */
export const FOLLOW_UP_STALE_DAYS = 7

export const EMPTY_EXTENDED_FOLLOW_UP: ExtendedFollowUp = {
  category: 'Deferred bid',
  inquireDate: '',
  description: '',
}

/**
 * A sent bid needs follow-up when it has been `sent` longer than the stale
 * window since the estimate date (or last follow-up), whichever is later.
 */
export function needsFollowUp(
  estimate: Estimate,
  now = Date.now(),
  staleDays = FOLLOW_UP_STALE_DAYS,
): boolean {
  if (estimate.status !== 'sent') return false
  const anchor =
    estimate.lastFollowedUpAt ??
    (estimate.dates.estimateDate
      ? new Date(`${estimate.dates.estimateDate}T00:00:00`).getTime()
      : estimate.updatedAt)
  if (Number.isNaN(anchor)) return daysSince(estimate.updatedAt, now) >= staleDays
  return daysSince(anchor, now) >= staleDays
}

export function followUpAgeDays(estimate: Estimate, now = Date.now()): number {
  const anchor =
    estimate.lastFollowedUpAt ??
    (estimate.dates.estimateDate
      ? new Date(`${estimate.dates.estimateDate}T00:00:00`).getTime()
      : estimate.updatedAt)
  return daysSince(Number.isNaN(anchor) ? estimate.updatedAt : anchor, now)
}

export function listStaleFollowUps(
  estimates: Estimate[],
  now = Date.now(),
  staleDays = FOLLOW_UP_STALE_DAYS,
): Estimate[] {
  return estimates
    .filter((e) => needsFollowUp(e, now, staleDays))
    .sort((a, b) => followUpAgeDays(b, now) - followUpAgeDays(a, now))
}

/** True when an inquire date is set (active extended follow-up). */
export function hasExtendedFollowUp(estimate: Estimate): boolean {
  return Boolean(estimate.extendedFollowUp?.inquireDate)
}

function localToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/**
 * Extended follow-up is due when inquireDate ≤ today and it has not been
 * marked completed since that inquire date.
 */
export function isExtendedFollowUpDue(
  estimate: Estimate,
  now = new Date(),
): boolean {
  const ext = estimate.extendedFollowUp
  if (!ext?.inquireDate) return false
  const today = todayIso(now)
  if (ext.inquireDate > today) return false
  if (ext.completedAt != null) {
    // Completed after the inquire window opened → done for this cycle.
    const inquireMs = new Date(`${ext.inquireDate}T00:00:00`).getTime()
    if (!Number.isNaN(inquireMs) && ext.completedAt >= inquireMs) return false
  }
  return true
}

/** Scheduled extended follow-ups not yet due (inquireDate in the future). */
export function isExtendedFollowUpUpcoming(
  estimate: Estimate,
  now = new Date(),
): boolean {
  const ext = estimate.extendedFollowUp
  if (!ext?.inquireDate) return false
  return ext.inquireDate > todayIso(now)
}

export function listDueExtendedFollowUps(
  estimates: Estimate[],
  now = new Date(),
): Estimate[] {
  return estimates
    .filter((e) => isExtendedFollowUpDue(e, now))
    .sort((a, b) => {
      const ad = a.extendedFollowUp!.inquireDate
      const bd = b.extendedFollowUp!.inquireDate
      return ad.localeCompare(bd)
    })
}

export function listUpcomingExtendedFollowUps(
  estimates: Estimate[],
  now = new Date(),
): Estimate[] {
  return estimates
    .filter((e) => isExtendedFollowUpUpcoming(e, now))
    .sort((a, b) => {
      const ad = a.extendedFollowUp!.inquireDate
      const bd = b.extendedFollowUp!.inquireDate
      return ad.localeCompare(bd)
    })
}

/** Days until inquire date (negative if overdue). */
export function daysUntilInquire(
  estimate: Estimate,
  now = new Date(),
): number | null {
  const iso = estimate.extendedFollowUp?.inquireDate
  if (!iso) return null
  return daysBetween(localToday(now), iso)
}

/** Date a deferred bid is waiting until (inquire date, else start date). */
export function deferredUntilIso(estimate: Estimate): string {
  return (
    estimate.extendedFollowUp?.inquireDate?.trim() ||
    estimate.dates.startDate?.trim() ||
    ''
  )
}

/** Status pill text — deferred includes the until date when known. */
export function statusBadgeLabel(estimate: Estimate): string {
  if (estimate.status !== 'deferred') return estimate.status
  const until = deferredUntilIso(estimate)
  return until ? `deferred · ${formatDate(until)}` : 'deferred'
}

export function normalizeExtendedFollowUp(
  value: ExtendedFollowUp | undefined | null,
): ExtendedFollowUp | undefined {
  if (!value) return undefined
  const inquireDate = value.inquireDate?.trim() ?? ''
  if (!inquireDate) return undefined
  return {
    category: value.category?.trim() || 'Other',
    inquireDate,
    description: value.description?.trim() ?? '',
    completedAt: value.completedAt,
  }
}

/** Finished-job maintenance inquire kinds (re-oil / refinish). */
export const MAINTENANCE_FOLLOW_UP_KINDS = ['Re-oil', 'Refinish'] as const
export type MaintenanceFollowUpKind =
  (typeof MAINTENANCE_FOLLOW_UP_KINDS)[number]

/** Years after completion to suggest for each maintenance kind. */
export const MAINTENANCE_FOLLOW_UP_YEARS: Record<
  MaintenanceFollowUpKind,
  number
> = {
  'Re-oil': 3,
  Refinish: 7,
}

export function isMaintenanceFollowUpKind(
  value: string,
): value is MaintenanceFollowUpKind {
  return (MAINTENANCE_FOLLOW_UP_KINDS as readonly string[]).includes(value)
}

/** Infer re-oil vs refinish from an existing extended follow-up description. */
export function maintenanceFollowUpKind(
  estimate: Estimate,
): MaintenanceFollowUpKind {
  const desc = estimate.extendedFollowUp?.description?.toLowerCase() ?? ''
  if (desc.includes('refinish')) return 'Refinish'
  return 'Re-oil'
}

/** Add years to an ISO date (or today); returns yyyy-mm-dd. */
export function addYearsIso(iso: string, years: number, now = new Date()): string {
  const base = iso
    ? new Date(`${iso}T00:00:00`)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (Number.isNaN(base.getTime())) {
    return todayIso(now)
  }
  base.setFullYear(base.getFullYear() + years)
  return todayIso(base)
}

/** Suggested inquire date for a finished job maintenance follow-up. */
export function suggestedMaintenanceInquireDate(
  estimate: Estimate,
  kind: MaintenanceFollowUpKind = 'Re-oil',
): string {
  const years = MAINTENANCE_FOLLOW_UP_YEARS[kind]
  return addYearsIso(estimate.dates.completionDate, years)
}

/** Build / update a Maintenance extended follow-up for a finished job. */
export function maintenanceFollowUpFromFinishedJob(
  _estimate: Estimate,
  kind: MaintenanceFollowUpKind,
  inquireDate: string,
): ExtendedFollowUp | undefined {
  return normalizeExtendedFollowUp({
    category: 'Maintenance',
    inquireDate,
    description: `${kind} inquiry`,
    completedAt: undefined,
  })
}
