import type { Area, LineItem } from '../types/estimate'
import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import {
  areaFloorSqFt,
  areaJobType,
  isInstallType,
  isLumberType,
  isPatchType,
  isRefinishType,
  round2,
} from './calc'

function sumFloorSqFt(areas: Area[]): number {
  return round2(areas.reduce((sum, a) => sum + areaFloorSqFt(a), 0))
}

function floorAreas(areas: Area[]): Area[] {
  return areas.filter((a) => a.type !== 'staircase')
}

/** Install and Patch areas — both need lumber and install-line sizing. */
export function installFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorAreas(areas).filter((a) =>
    isLumberType(areaJobType(a, defaultJobType)),
  )
}

/** Full install rooms only (excludes patches). */
export function installOnlyFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorAreas(areas).filter((a) => {
    const type = areaJobType(a, defaultJobType)
    return isInstallType(type) && !isPatchType(type)
  })
}

/** Nested or top-level Patch areas. */
export function patchFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorAreas(areas).filter((a) =>
    isPatchType(areaJobType(a, defaultJobType)),
  )
}

export function refinishFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorAreas(areas).filter((a) =>
    isRefinishType(areaJobType(a, defaultJobType)),
  )
}

/**
 * Rooms that get full sand & finish labor (not light Clean/Re-Coat).
 * Pure recoat rooms are excluded — they use their own profile lines.
 */
export function sandFinishFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  return floorAreas(areas).filter((a) => {
    const type = areaJobType(a, defaultJobType)
    if (isPatchType(type)) return false
    if (/re-?coat/i.test(type) && !/refinish/i.test(type)) return false
    if (isInstallType(type)) return true
    return isRefinishType(type)
  })
}

/**
 * Floor areas that receive a share of shared labor (vacuum, unload, etc.).
 * Patch areas are excluded so a small repair doesn't inflate job-wide hours;
 * pure-patch jobs fall back to all floor areas.
 */
export function sharedFloorAreas(
  areas: Area[],
  defaultJobType: string,
): Area[] {
  const floors = floorAreas(areas)
  const nonPatch = floors.filter(
    (a) => !isPatchType(areaJobType(a, defaultJobType)),
  )
  return nonPatch.length > 0 ? nonPatch : floors
}

/**
 * Square footage used to size a worksheet line's auto hours.
 * Patch lines size from patch sq ft only; install lines from Install rooms
 * (falling back to patches when the only lumber work is a repair).
 * Refinish lines only count refinish areas. Shared lines size from non-patch
 * floor sq ft once.
 *
 * When no areas are typed for a line's kind yet, fall back to the estimate
 * job type + measured floor so hours still populate (e.g. Install job whose
 * rooms haven't been typed, or Refinish job with empty room job types).
 */
export function laborPoolSqFtForItem(
  item: LineItem,
  areas: Area[],
  defaultJobType: string,
  fallbackJobSqFt: number,
): number {
  if (item.autoStairHours) return 0
  if (!item.autoHours) return fallbackJobSqFt
  if (areas.length === 0) return fallbackJobSqFt

  const kind = classifyWorksheetLaborKind(item.category)
  if (kind === 'stair') return 0

  const installOnly = installOnlyFloorAreas(areas, defaultJobType)
  const patches = patchFloorAreas(areas, defaultJobType)
  const refinish = refinishFloorAreas(areas, defaultJobType)
  const sandFinish = sandFinishFloorAreas(areas, defaultJobType)
  const shared = sharedFloorAreas(areas, defaultJobType)
  const allFloorSq = sumFloorSqFt(floorAreas(areas))
  const lumber = installFloorAreas(areas, defaultJobType)
  const floorOrFallback = allFloorSq > 0 ? allFloorSq : fallbackJobSqFt
  // Full sand/finish — install + refinish rooms; not light recoat-only rooms.
  const finishSq = sumFloorSqFt(sandFinish)

  if (kind === 'refinish') {
    if (finishSq > 0) return finishSq
    // Estimate is a refinish job but rooms aren't typed yet — use floor total.
    if (isRefinishType(defaultJobType) && !/re-?coat/i.test(defaultJobType)) {
      return floorOrFallback
    }
    // Pure install / ISF job (rooms not typed yet) still finishes new floors.
    if (isInstallType(defaultJobType) && !isPatchType(defaultJobType)) {
      return floorOrFallback
    }
    // Patch-only wood work: don't size full-floor sanding from patch sq ft.
    if (lumber.length > 0) return 0
    return floorOrFallback
  }
  if (kind === 'shared') {
    const sq = sumFloorSqFt(shared)
    return sq > 0 ? sq : fallbackJobSqFt
  }
  if (kind === 'patch') {
    if (patches.length > 0) return sumFloorSqFt(patches)
    return 0
  }
  // install — full install rooms; if none, patches are the lumber work
  if (installOnly.length > 0) return sumFloorSqFt(installOnly)
  if (patches.length > 0) return sumFloorSqFt(patches)
  // Estimate is an install job but rooms aren't typed install yet.
  if (isInstallType(defaultJobType) && !isPatchType(defaultJobType)) {
    return floorOrFallback
  }
  if (refinish.length > 0) return 0
  return floorOrFallback
}
