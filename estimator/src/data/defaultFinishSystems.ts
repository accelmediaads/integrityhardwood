import type { FinishKind, FinishSystemBundle } from '../types/settings'

/** Stable finish-system kinds used for worksheet / companion material swaps. */
export const FINISH_KINDS: FinishKind[] = ['waterborne', 'oil_based', 'oil']

export const FINISH_KIND_LABELS: Record<FinishKind, string> = {
  waterborne: 'Waterborne',
  oil_based: 'Oil-based poly',
  oil: 'Oil / penetrating',
}

/**
 * Default companions + worksheet coat lines per finish system.
 * Accepting a finish of that kind loads companions and keeps only these
 * worksheet categories among the finish-system-controlled set.
 */
export function buildDefaultFinishSystemBundles(): FinishSystemBundle[] {
  return [
    {
      kind: 'waterborne',
      materialIds: ['mat_sealer'],
      categoryNames: ['stain/seal', 'wp', '1st', '2nd', 'final'],
    },
    {
      kind: 'oil_based',
      materialIds: ['mat_rustic_duraseal_quick_dry_sealer_oil_based'],
      categoryNames: ['stain/seal', 'wp', '1st', '2nd', 'final'],
    },
    {
      kind: 'oil',
      // Penetrating oil is the topcoat; no poly sealer / multi-coat lines.
      materialIds: [],
      categoryNames: ['stain/seal'],
    },
  ]
}
