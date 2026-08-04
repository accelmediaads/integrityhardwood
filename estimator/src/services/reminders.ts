import type { Estimate } from '../types/estimate'
import { daysBetween, todayIso } from '../utils/date'
import {
  daysUntilInquire,
  isExtendedFollowUpDue,
  needsFollowUp,
} from './followUp'

/** Jobs starting within this many days (inclusive) are "starting soon". */
export const START_SOON_DAYS = 3

export type ReminderKind =
  | 'stale_bid'
  | 'extended_followup'
  | 'starting_soon'
  | 'in_progress'

export interface Reminder {
  kind: ReminderKind
  estimateId: string
  label: string
}

function localToday(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** Accepted (or sent) jobs with a start date within START_SOON_DAYS. */
export function isStartingSoon(
  estimate: Estimate,
  now = new Date(),
  windowDays = START_SOON_DAYS,
): boolean {
  if (
    estimate.status === 'declined' ||
    estimate.status === 'draft' ||
    estimate.status === 'done'
  ) {
    return false
  }
  if (!estimate.dates.startDate) return false
  const days = daysBetween(localToday(now), estimate.dates.startDate)
  if (days == null) return false
  return days >= 0 && days <= windowDays
}

/** Job has started (start ≤ today) and not yet past completion (if set). */
export function isInProgress(estimate: Estimate, now = new Date()): boolean {
  if (estimate.status !== 'accepted') return false
  if (!estimate.dates.startDate) return false
  const today = todayIso(now)
  if (estimate.dates.startDate > today) return false
  if (estimate.dates.completionDate && estimate.dates.completionDate < today) {
    return false
  }
  return true
}

/**
 * Completed work: status `done`, or accepted with a completion date on/before today.
 * Open-ended accepted jobs (no completion date) stay out of this list.
 */
export function isFinishedJob(estimate: Estimate, now = new Date()): boolean {
  if (estimate.status === 'done') return true
  if (estimate.status !== 'accepted') return false
  const done = estimate.dates.completionDate?.trim()
  if (!done) return false
  return done <= todayIso(now)
}

/** Finished jobs, newest completion date first. */
export function listFinishedJobs(
  estimates: Estimate[],
  now = new Date(),
): Estimate[] {
  return estimates
    .filter((e) => isFinishedJob(e, now))
    .sort((a, b) =>
      b.dates.completionDate.localeCompare(a.dates.completionDate),
    )
}

export function remindersForEstimate(
  estimate: Estimate,
  now = new Date(),
): Reminder[] {
  const out: Reminder[] = []
  if (needsFollowUp(estimate, now.getTime())) {
    out.push({
      kind: 'stale_bid',
      estimateId: estimate.id,
      label: 'Follow up',
    })
  }
  if (isExtendedFollowUpDue(estimate, now)) {
    const days = daysUntilInquire(estimate, now)
    const cat = estimate.extendedFollowUp?.category
    out.push({
      kind: 'extended_followup',
      estimateId: estimate.id,
      label:
        days != null && days < 0
          ? `Inquire overdue${cat ? `: ${cat}` : ''}`
          : `Inquire now${cat ? `: ${cat}` : ''}`,
    })
  }
  if (isStartingSoon(estimate, now)) {
    const days = daysBetween(localToday(now), estimate.dates.startDate)
    out.push({
      kind: 'starting_soon',
      estimateId: estimate.id,
      label:
        days === 0 ? 'Starts today' : days === 1 ? 'Starts tomorrow' : `Starts in ${days}d`,
    })
  } else if (isInProgress(estimate, now)) {
    out.push({
      kind: 'in_progress',
      estimateId: estimate.id,
      label: 'In progress',
    })
  }
  return out
}

export function collectReminders(
  estimates: Estimate[],
  now = new Date(),
): Reminder[] {
  return estimates.flatMap((e) => remindersForEstimate(e, now))
}
