/** Format an ISO date (yyyy-mm-dd) for display. Empty → "--". */
export function formatDate(iso: string): string {
  if (!iso) return '--'
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US')
}

/** Local calendar day as yyyy-mm-dd. */
export function todayIso(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Parse yyyy-mm-dd as local midnight; invalid → null. */
export function parseIsoDate(iso: string): Date | null {
  if (!iso) return null
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Whole calendar days from `from` (local midnight) to `toIso`. */
export function daysBetween(from: Date, toIso: string): number | null {
  const to = parseIsoDate(toIso)
  if (!to) return null
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  return Math.round((to.getTime() - start.getTime()) / (24 * 60 * 60 * 1000))
}

/** Whole days since a timestamp (or ISO date) relative to `now`. */
export function daysSince(tsOrIso: number | string, now = Date.now()): number {
  const then =
    typeof tsOrIso === 'number'
      ? tsOrIso
      : (parseIsoDate(tsOrIso)?.getTime() ?? now)
  return Math.floor((now - then) / (24 * 60 * 60 * 1000))
}

export function slugify(value: string): string {
  return (
    value.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') ||
    'estimate'
  )
}
