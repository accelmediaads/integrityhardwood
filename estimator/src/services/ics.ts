import type { Estimate } from '../types/estimate'
import { slugify } from '../utils/date'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** UTC stamp for DTSTAMP / UID uniqueness. */
function icsUtcStamp(d = new Date()): string {
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  )
}

/** All-day ICS date (VALUE=DATE): yyyymmdd from yyyy-mm-dd. */
function icsDate(iso: string): string {
  return iso.replace(/-/g, '')
}

/**
 * Exclusive end date for all-day events: day after completion, or day after
 * start when completion is missing.
 */
function exclusiveEndIso(startIso: string, completionIso: string): string {
  const end = completionIso || startIso
  const d = new Date(`${end}T00:00:00`)
  d.setDate(d.getDate() + 1)
  const y = d.getFullYear()
  const m = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  return `${y}-${m}-${day}`
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/**
 * Build a single VEVENT ICS calendar file for a job's start→completion window.
 * Returns null when there is no start date.
 */
export function buildJobIcs(estimate: Estimate): string | null {
  const start = estimate.dates.startDate
  if (!start) return null

  const endExclusive = exclusiveEndIso(start, estimate.dates.completionDate)
  const summary = escapeIcs(
    `${estimate.job.jobType || 'Job'}: ${estimate.customer.name || 'Untitled'}`,
  )
  const location = escapeIcs(
    [estimate.customer.address, estimate.customer.city, estimate.customer.state]
      .filter(Boolean)
      .join(', '),
  )
  const description = escapeIcs(
    [
      estimate.job.description,
      estimate.customer.phone ? `Phone: ${estimate.customer.phone}` : '',
      estimate.customer.email ? `Email: ${estimate.customer.email}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  )
  const uid = `${estimate.id}@hw-estimator`
  const stamp = icsUtcStamp()

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Integrity Hardwood//HW-Estimator//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(start)}`,
    `DTEND;VALUE=DATE:${icsDate(endExclusive)}`,
    `SUMMARY:${summary}`,
    location ? `LOCATION:${location}` : '',
    description ? `DESCRIPTION:${description}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

export function downloadJobIcs(estimate: Estimate): boolean {
  const body = buildJobIcs(estimate)
  if (!body) return false
  const blob = new Blob([body], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `job-${slugify(estimate.customer.name || estimate.id)}.ics`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return true
}
