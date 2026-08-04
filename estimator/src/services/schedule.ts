import type { Estimate } from '../types/estimate'
import { daysBetween, todayIso } from '../utils/date'

export interface ScheduledJob {
  estimate: Estimate
  startDate: string
  completionDate: string
  /** True when start ≤ today ≤ completion (or no completion). */
  active: boolean
}

/**
 * Estimates with a start date, sorted chronologically.
 * Optionally limit to a yyyy-mm month or yyyy year window overlapping start→completion.
 */
export function listScheduledJobs(
  estimates: Estimate[],
  options?: {
    monthKey?: string
    yearKey?: string
    includeStatuses?: Estimate['status'][]
  },
): ScheduledJob[] {
  const include = options?.includeStatuses
  const monthKey = options?.monthKey
  const yearKey = options?.yearKey
  const today = todayIso()

  return estimates
    .filter((e) => {
      if (!e.dates.startDate) return false
      if (include && !include.includes(e.status)) return false
      if (e.status === 'declined') return false
      if (monthKey) {
        const start = e.dates.startDate.slice(0, 7)
        const end = (e.dates.completionDate || e.dates.startDate).slice(0, 7)
        if (monthKey < start || monthKey > end) return false
      }
      if (yearKey) {
        const start = e.dates.startDate.slice(0, 4)
        const end = (e.dates.completionDate || e.dates.startDate).slice(0, 4)
        if (yearKey < start || yearKey > end) return false
      }
      return true
    })
    .map((estimate) => {
      const startDate = estimate.dates.startDate
      const completionDate = estimate.dates.completionDate || startDate
      const active =
        startDate <= today &&
        (!estimate.dates.completionDate || estimate.dates.completionDate >= today)
      return { estimate, startDate, completionDate, active }
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
}

export function daysUntilStart(startDate: string, now = new Date()): number | null {
  return daysBetween(
    new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    startDate,
  )
}
