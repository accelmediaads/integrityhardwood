import type { FinishKind, FinishSystemBundle } from '../types/settings'
import { SHOP_FINISH_SYSTEM_BUNDLES } from './shopSnapshot/finishSystemBundles'

/** Stable finish-system kinds used for worksheet / companion material swaps. */
export const FINISH_KINDS: FinishKind[] = ['waterborne', 'oil_based', 'oil']

export const FINISH_KIND_LABELS: Record<FinishKind, string> = {
  waterborne: 'Waterborne',
  oil_based: 'Oil-based poly',
  oil: 'Oil / penetrating',
}

/**
 * Default companions + worksheet coat lines per finish system.
 * Captured from the live Integrity Hardwood settings snapshot.
 */
export function buildDefaultFinishSystemBundles(): FinishSystemBundle[] {
  return SHOP_FINISH_SYSTEM_BUNDLES.map((b) => ({
    ...b,
    materialIds: [...b.materialIds],
    categoryNames: [...b.categoryNames],
  }))
}

/** Maps legacy short finish worksheet names onto shop labels. */
const FINISH_CATEGORY_ALIASES: Record<string, string> = {
  'stain/seal': 'Stain/Seal',
  wp: 'Water Pop',
  '1st': 'Finish 1st Coat',
  '2nd': 'Finish 2nd Coat',
  final: 'Finish Final Coat',
}

/** Rewrites abbreviated finish bundle category names to shop labels. */
export function upgradeFinishSystemBundleNames(
  bundles: FinishSystemBundle[],
): FinishSystemBundle[] {
  return bundles.map((b) => ({
    ...b,
    categoryNames: b.categoryNames.map(
      (name) => FINISH_CATEGORY_ALIASES[name.trim().toLowerCase()] ?? name,
    ),
  }))
}
