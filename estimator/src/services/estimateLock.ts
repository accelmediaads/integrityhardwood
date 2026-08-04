import type { Estimate } from '../types/estimate'

/** Done jobs are locked — pricing and scope stay frozen. */
export function isEstimateLocked(estimate: Pick<Estimate, 'status'>): boolean {
  return estimate.status === 'done'
}

/**
 * Fields that may still change while a done job is locked.
 * Changing `status` away from `done` unlocks the estimate.
 */
const LOCKED_EDITABLE_KEYS = new Set<string>([
  'status',
  'extendedFollowUp',
  'futureNotes',
  'files',
  'photos',
  'lastFollowedUpAt',
  'followUpNote',
  'updatedAt',
  'syncVersion',
])

/** Whether an updateEstimate patch is allowed on a (possibly locked) job. */
export function isLockedEditAllowed(
  estimate: Estimate,
  patch: Partial<Estimate>,
): boolean {
  if (!isEstimateLocked(estimate)) return true
  if (patch.status !== undefined && patch.status !== 'done') return true
  return Object.keys(patch).every((key) => LOCKED_EDITABLE_KEYS.has(key))
}
