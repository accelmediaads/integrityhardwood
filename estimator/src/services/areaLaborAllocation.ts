import type { Area, LineItem } from '../types/estimate'
import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import {
  areaFloorSqFt,
  lineItemHours,
  round2,
  totalStairRises,
} from './calc'
import {
  installOnlyFloorAreas,
  laborPoolSqFtForItem,
  patchFloorAreas,
  refinishFloorAreas,
  sharedFloorAreas,
} from './laborPools'

function areaRises(area: Area): number {
  if (area.type !== 'staircase') return 0
  return Math.max(area.steps, 0)
}

function toTargets(
  areas: Area[],
  weightOf: (area: Area) => number,
): Array<{ id: string; weight: number }> {
  return areas.map((a) => ({ id: a.id, weight: weightOf(a) }))
}

/**
 * Splits `hours` across targets by weight. Remainder goes to the largest
 * weight so parts always sum to the original.
 */
function distributeByWeight(
  hours: number,
  targets: Array<{ id: string; weight: number }>,
  into: Map<string, number>,
): void {
  if (hours === 0 || targets.length === 0) return
  const positive = targets.filter((t) => t.weight > 0)
  const pool =
    positive.length > 0 ? positive : targets.map((t) => ({ ...t, weight: 1 }))
  const totalWeight = pool.reduce((sum, t) => sum + t.weight, 0)
  if (totalWeight <= 0) return

  let allocated = 0
  let bestId = pool[0].id
  let bestWeight = -1
  for (const t of pool) {
    if (t.weight > bestWeight) {
      bestWeight = t.weight
      bestId = t.id
    }
    const share = round2((hours * t.weight) / totalWeight)
    into.set(t.id, round2((into.get(t.id) ?? 0) + share))
    allocated = round2(allocated + share)
  }
  const drift = round2(hours - allocated)
  if (drift !== 0) {
    into.set(bestId, round2((into.get(bestId) ?? 0) + drift))
  }
}

/**
 * Allocates worksheet labor hours onto measured areas:
 * - Stair-rise lines → staircases by rise count
 * - Patch lines (Patch Install, fill/swap) → patch areas only
 * - Install lines → Install rooms (or patches when that is the only lumber work)
 * - Refinish lines → Refinish areas only
 * - Shared lines → non-patch floor areas
 * Falls back to all floors (or stairs) when a kind has no matching areas so
 * manual hours are never dropped.
 *
 * Base shares sum to worksheet hours. When `applyComplexity` is true (default),
 * each area's hours are then multiplied by (1 + complexity%), so difficult
 * rooms/patches carry extra time.
 */
export function allocateAreaLaborHours(
  areas: Area[],
  lineItems: LineItem[],
  defaultJobType: string,
  jobSquareFeet: number,
  options?: { applyComplexity?: boolean },
): Map<string, number> {
  const applyComplexity = options?.applyComplexity !== false
  const hoursByArea = new Map<string, number>()
  for (const area of areas) hoursByArea.set(area.id, 0)
  if (areas.length === 0 || lineItems.length === 0) return hoursByArea

  const stairRises = totalStairRises(areas)
  const floors = areas.filter((a) => a.type !== 'staircase')
  const stairs = areas.filter((a) => a.type === 'staircase')

  const allFloorTargets = toTargets(floors, areaFloorSqFt)
  const stairTargets = toTargets(stairs, areaRises)
  const installOnlyTargets = toTargets(
    installOnlyFloorAreas(areas, defaultJobType),
    areaFloorSqFt,
  )
  const patchTargets = toTargets(
    patchFloorAreas(areas, defaultJobType),
    areaFloorSqFt,
  )
  const refinishTargets = toTargets(
    refinishFloorAreas(areas, defaultJobType),
    areaFloorSqFt,
  )
  // Sanding / finish coats land on both install and refinish rooms.
  const finishTargets =
    installOnlyTargets.length > 0 || refinishTargets.length > 0
      ? [...installOnlyTargets, ...refinishTargets]
      : []
  const sharedTargets = toTargets(
    sharedFloorAreas(areas, defaultJobType),
    areaFloorSqFt,
  )

  const fallbackFloorOrStair =
    allFloorTargets.length > 0 ? allFloorTargets : stairTargets

  for (const item of lineItems) {
    const poolSqFt = laborPoolSqFtForItem(
      item,
      areas,
      defaultJobType,
      jobSquareFeet,
    )
    const hours = lineItemHours(item, poolSqFt, stairRises)
    if (hours === 0) continue

    const kind = classifyWorksheetLaborKind(item.category)
    const isStairLine = item.autoStairHours || kind === 'stair'

    let targets: Array<{ id: string; weight: number }>
    if (isStairLine) {
      targets = stairTargets.length > 0 ? stairTargets : allFloorTargets
    } else if (kind === 'patch') {
      targets =
        patchTargets.length > 0 ? patchTargets : fallbackFloorOrStair
    } else if (kind === 'install') {
      targets =
        installOnlyTargets.length > 0
          ? installOnlyTargets
          : patchTargets.length > 0
            ? patchTargets
            : fallbackFloorOrStair
    } else if (kind === 'refinish') {
      targets =
        finishTargets.length > 0 ? finishTargets : fallbackFloorOrStair
    } else {
      // shared
      targets =
        sharedTargets.length > 0 ? sharedTargets : fallbackFloorOrStair
    }

    distributeByWeight(hours, targets, hoursByArea)
  }

  if (applyComplexity) {
    for (const area of areas) {
      const base = hoursByArea.get(area.id) ?? 0
      if (base === 0) continue
      const factor = 1 + Math.max(area.complexity, 0) / 100
      hoursByArea.set(area.id, round2(base * factor))
    }
  }

  return hoursByArea
}

/**
 * Extra hours from per-area complexity % (on top of worksheet allocation).
 */
export function areaComplexityExtraHours(
  areas: Area[],
  lineItems: LineItem[],
  defaultJobType: string,
  jobSquareFeet: number,
): number {
  const base = allocateAreaLaborHours(
    areas,
    lineItems,
    defaultJobType,
    jobSquareFeet,
    { applyComplexity: false },
  )
  let extra = 0
  for (const area of areas) {
    const hours = base.get(area.id) ?? 0
    if (hours <= 0) continue
    extra += (hours * Math.max(area.complexity, 0)) / 100
  }
  return round2(extra)
}

export { isRefinishType } from './calc'
