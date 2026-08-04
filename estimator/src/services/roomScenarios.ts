import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import type { Area, Estimate, LineItem } from '../types/estimate'
import {
  areaFloorSqFt,
  areaJobType,
  computeTotals,
  isExclusiveInstallType,
  isExclusiveRefinishType,
  isNestedPatch,
  isPatchType,
  round2,
  roundMoney,
} from './calc'

export type RoomScenarioId = 'install' | 'refinish' | 'combined'

export interface RoomScenarioPriceRow {
  id: RoomScenarioId
  label: string
  /** Room / area names included in this option. */
  includes: string[]
  amount: number
  areaIds: string[]
}

export interface RoomScenarioTotals {
  /** True when the job has both Install rooms and Refinish rooms. */
  showScenarioPricing: boolean
  installAreaIds: string[]
  refinishAreaIds: string[]
  scenarios: RoomScenarioPriceRow[]
  installAloneTotal: number
  refinishAloneTotal: number
  combinedTotal: number
}

function floorOrStairAreas(areas: Area[]): Area[] {
  return areas
}

/** Pure Install rooms/stairs (excludes compound Refinish+Install and patches). */
export function exclusiveInstallAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorOrStairAreas(areas).filter((a) => {
    if (isNestedPatch(a)) return false
    const type = areaJobType(a, defaultJobType)
    if (isPatchType(type)) return false
    return isExclusiveInstallType(type)
  })
}

/** Pure Refinish rooms/stairs (Clear/Clean Recoat uses job aspects instead). */
export function exclusiveRefinishAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorOrStairAreas(areas).filter((a) => {
    if (isNestedPatch(a)) return false
    return isExclusiveRefinishType(areaJobType(a, defaultJobType))
  })
}

/** Patches ride with the Install option (new wood). */
function patchAreasForInstall(areas: Area[], defaultJobType: string): Area[] {
  return areas.filter((a) => {
    if (isNestedPatch(a)) return true
    return isPatchType(areaJobType(a, defaultJobType))
  })
}

/**
 * Areas included in a room-based bid option.
 * Combined = all areas. Install = install rooms + patches. Refinish = refinish rooms.
 */
export function areasForRoomScenario(
  areas: Area[],
  defaultJobType: string,
  mode: RoomScenarioId,
): Area[] {
  if (mode === 'combined') return areas
  if (mode === 'install') {
    const ids = new Set([
      ...exclusiveInstallAreas(areas, defaultJobType).map((a) => a.id),
      ...patchAreasForInstall(areas, defaultJobType).map((a) => a.id),
    ])
    return areas.filter((a) => ids.has(a.id))
  }
  const ids = new Set(
    exclusiveRefinishAreas(areas, defaultJobType).map((a) => a.id),
  )
  return areas.filter((a) => ids.has(a.id))
}

/**
 * Worksheet lines for a scenario.
 * Shared and sand/finish (refinish-kind) stay in every option and size from the
 * rooms kept in that option. Stair-rise lines only in Combined (stairs aren't
 * in alone area sets). Install/patch lines only in Install; install lines
 * dropped from Refinish alone.
 */
export function lineItemsForRoomScenario(
  lineItems: LineItem[],
  mode: RoomScenarioId,
): LineItem[] {
  if (mode === 'combined') return lineItems
  return lineItems.filter((item) => {
    const kind = classifyWorksheetLaborKind(item.category)
    if (kind === 'stair') return false
    if (kind === 'shared' || kind === 'refinish') return true
    if (mode === 'install') return kind === 'install' || kind === 'patch'
    return false
  })
}

function areaLabel(area: Area): string {
  const name = area.name.trim()
  if (name) return name
  if (area.type === 'staircase') return 'Stairs'
  if (isNestedPatch(area) || area.parentId) return 'Patch'
  return area.type === 'closet' ? 'Closet' : 'Room'
}

function includesForAreas(areas: Area[]): string[] {
  return areas
    .filter((a) => a.type !== 'staircase' || areaFloorSqFt(a) > 0 || a.steps > 0)
    .map(areaLabel)
}

function scopedEstimate(
  estimate: Estimate,
  mode: RoomScenarioId,
): Estimate {
  const defaultJobType = estimate.job.jobType
  const areas = areasForRoomScenario(estimate.areas, defaultJobType, mode)
  const lineItems = lineItemsForRoomScenario(estimate.lineItems ?? [], mode)
  // Drop patch materials whose area was excluded, and keep stair millwork out
  // of alone options (stairs only appear under Combined).
  const areaIds = new Set(areas.map((a) => a.id))
  const materials = (estimate.materials ?? []).filter((line) => {
    if (mode !== 'combined' && line.stairAuto) return false
    if (!line.areaId) return true
    return areaIds.has(line.areaId)
  })

  const jobType =
    mode === 'install'
      ? 'Install'
      : mode === 'refinish'
        ? 'Refinish'
        : estimate.job.jobType

  const floorSq = round2(
    areas
      .filter((a) => a.type !== 'staircase' && !isNestedPatch(a))
      .reduce((sum, a) => sum + areaFloorSqFt(a), 0),
  )

  return {
    ...estimate,
    areas,
    lineItems,
    materials,
    job: {
      ...estimate.job,
      jobType,
      squareFeet: floorSq > 0 ? floorSq : estimate.job.squareFeet,
    },
  }
}

/** True when the estimate has both exclusive Install and Refinish rooms. */
export function hasMixedInstallRefinishRooms(estimate: Estimate): boolean {
  const jobType = estimate.job.jobType
  const installSq = exclusiveInstallAreas(estimate.areas, jobType).reduce(
    (sum, a) => sum + areaFloorSqFt(a),
    0,
  )
  const refinishSq = exclusiveRefinishAreas(estimate.areas, jobType).reduce(
    (sum, a) => sum + areaFloorSqFt(a),
    0,
  )
  return installSq > 0 && refinishSq > 0
}

/**
 * Bid options from room job types:
 * Install alone / Refinish alone / Combined.
 * Shared worksheet lines size from the rooms kept in each option (once each).
 */
export function resolveRoomScenarioTotals(
  estimate: Estimate,
): RoomScenarioTotals {
  const jobType = estimate.job.jobType
  const installAreas = exclusiveInstallAreas(estimate.areas, jobType)
  const refinishAreas = exclusiveRefinishAreas(estimate.areas, jobType)
  const installAreaIds = installAreas.map((a) => a.id)
  const refinishAreaIds = refinishAreas.map((a) => a.id)

  const empty: RoomScenarioTotals = {
    showScenarioPricing: false,
    installAreaIds,
    refinishAreaIds,
    scenarios: [],
    installAloneTotal: 0,
    refinishAloneTotal: 0,
    combinedTotal: 0,
  }

  if (!hasMixedInstallRefinishRooms(estimate)) return empty

  const installScoped = scopedEstimate(estimate, 'install')
  const refinishScoped = scopedEstimate(estimate, 'refinish')
  const combinedScoped = scopedEstimate(estimate, 'combined')

  const installAloneTotal = computeTotals(installScoped).grandTotal
  const refinishAloneTotal = computeTotals(refinishScoped).grandTotal
  const combinedTotal = computeTotals(combinedScoped).grandTotal

  const installIncludes = includesForAreas(installScoped.areas)
  const refinishIncludes = includesForAreas(refinishScoped.areas)

  const scenarios: RoomScenarioPriceRow[] = [
    {
      id: 'install',
      label: 'Install / sand / finish',
      includes: installIncludes,
      amount: installAloneTotal,
      areaIds: installScoped.areas.map((a) => a.id),
    },
    {
      id: 'refinish',
      label: 'Refinish',
      includes: refinishIncludes,
      amount: refinishAloneTotal,
      areaIds: refinishScoped.areas.map((a) => a.id),
    },
    {
      id: 'combined',
      label: 'Install + Refinish (combined)',
      includes: includesForAreas(estimate.areas),
      amount: combinedTotal,
      areaIds: estimate.areas.map((a) => a.id),
    },
  ]

  const amounts = new Set(
    [installAloneTotal, refinishAloneTotal, combinedTotal].map((n) =>
      roundMoney(n),
    ),
  )
  const showScenarioPricing =
    (installAloneTotal > 0 || refinishAloneTotal > 0) && amounts.size >= 1

  return {
    showScenarioPricing,
    installAreaIds,
    refinishAreaIds,
    scenarios,
    installAloneTotal,
    refinishAloneTotal,
    combinedTotal,
  }
}
