import type { Area, LineItem, MaterialLine } from '../types/estimate'
import type { Settings } from '../types/settings'
import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import {
  areaFloorSqFt,
  areaJobType,
  materialQuantity,
  round2,
} from './calc'
import { aspectIdForJobType, isBlankAspect } from './jobAspects'
import {
  categoryKey,
  getJobTypeProfile,
  profileHasSelections,
} from './jobTypeProfile'
import {
  installFloorAreas,
  laborPoolSqFtForItem as laborPoolSqFtByKind,
  sharedFloorAreas,
} from './laborPools'

function floorAreas(areas: Area[]): Area[] {
  return areas.filter((a) => a.type !== 'staircase')
}

function sumFloorSqFt(list: Area[]): number {
  return round2(list.reduce((sum, a) => sum + areaFloorSqFt(a), 0))
}

function isWoodSizedCategory(category: string): boolean {
  return (
    category === 'lumber' ||
    category === 'adhesive' ||
    category === 'fastener' ||
    category === 'filler'
  )
}

/** Areas whose configured profile lists this catalog material. */
export function areasOwningMaterial(
  materialId: string,
  areas: Area[],
  defaultJobType: string,
  settings: Settings,
): Area[] {
  return floorAreas(areas).filter((area) => {
    const type = areaJobType(area, defaultJobType)
    const profile = getJobTypeProfile(settings, type)
    return (
      profileHasSelections(profile) &&
      profile!.materialIds.includes(materialId)
    )
  })
}

/** Areas whose configured profile lists this worksheet category name. */
export function areasOwningCategory(
  categoryName: string,
  areas: Area[],
  defaultJobType: string,
  settings: Settings,
): Area[] {
  const key = categoryKey(categoryName)
  if (!key) return []
  const nameById = new Map(
    settings.categories.map((c) => [c.id, categoryKey(c.name)]),
  )
  return floorAreas(areas).filter((area) => {
    const type = areaJobType(area, defaultJobType)
    const profile = getJobTypeProfile(settings, type)
    if (!profile || profile.categoryIds.length === 0) return false
    return profile.categoryIds.some((id) => nameById.get(id) === key)
  })
}

/** Areas whose effective job type maps to this aspect id. */
export function areasForAspect(
  aspectId: string,
  areas: Area[],
  defaultJobType: string,
): Area[] {
  if (!aspectId.trim()) return []
  return floorAreas(areas).filter(
    (area) => aspectIdForJobType(areaJobType(area, defaultJobType)) === aspectId,
  )
}

/**
 * Auto-qty for a material: calculate each owning room separately (ceil), then
 * add. Shared/manual fallbacks use a single pool.
 */
export function resolveMaterialLineQuantity(
  line: MaterialLine,
  areas: Area[],
  defaultJobType: string,
  jobSquareFeet: number,
  installSquareFeet: number,
  patchSquareFeet: number,
  wasteFactor: number,
  settings?: Settings,
): number {
  const qtyFor = (sqFt: number) => materialQuantity(line, sqFt, wasteFactor)

  if (line.areaId) {
    const area = areas.find((a) => a.id === line.areaId)
    return qtyFor(area ? areaFloorSqFt(area) : 0)
  }

  if (!line.autoQuantity || line.coverageSqFt <= 0) {
    return Math.max(line.quantity, 1)
  }

  // Wood: each install/patch room separately, then sum.
  if (isWoodSizedCategory(line.category)) {
    const woodRooms = installFloorAreas(areas, defaultJobType)
    if (woodRooms.length > 0) {
      return woodRooms.reduce((sum, a) => sum + qtyFor(areaFloorSqFt(a)), 0)
    }
    const woodSq =
      line.category === 'filler'
        ? installSquareFeet + patchSquareFeet > 0
          ? installSquareFeet + patchSquareFeet
          : jobSquareFeet
        : installSquareFeet + patchSquareFeet
    return qtyFor(woodSq)
  }

  if (settings) {
    const owned = areasOwningMaterial(
      line.materialId,
      areas,
      defaultJobType,
      settings,
    )
    if (owned.length > 0) {
      return owned.reduce((sum, a) => sum + qtyFor(areaFloorSqFt(a)), 0)
    }
  }

  if (!isBlankAspect(line.aspectId)) {
    const owned = areasForAspect(line.aspectId!, areas, defaultJobType)
    if (owned.length > 0) {
      return owned.reduce((sum, a) => sum + qtyFor(areaFloorSqFt(a)), 0)
    }
    return 0
  }

  return qtyFor(jobSquareFeet)
}

export function resolveMaterialLineCost(
  line: MaterialLine,
  areas: Area[],
  defaultJobType: string,
  jobSquareFeet: number,
  installSquareFeet: number,
  patchSquareFeet: number,
  wasteFactor: number,
  settings?: Settings,
): number {
  const qty = resolveMaterialLineQuantity(
    line,
    areas,
    defaultJobType,
    jobSquareFeet,
    installSquareFeet,
    patchSquareFeet,
    wasteFactor,
    settings,
  )
  return Math.round(qty * line.unitPrice * 100) / 100
}

/**
 * Display / reporting sq ft for a material (sum of rooms that own it).
 * Prefer {@link resolveMaterialLineQuantity} for actual order qty.
 */
export function resolveMaterialLineSqFt(
  line: MaterialLine,
  areas: Area[],
  defaultJobType: string,
  jobSquareFeet: number,
  installSquareFeet: number,
  patchSquareFeet: number,
  settings?: Settings,
): number {
  if (line.areaId) {
    const area = areas.find((a) => a.id === line.areaId)
    return area ? areaFloorSqFt(area) : 0
  }
  if (isWoodSizedCategory(line.category)) {
    const wood = installFloorAreas(areas, defaultJobType)
    if (wood.length > 0) return sumFloorSqFt(wood)
    if (line.category === 'filler') {
      const w = installSquareFeet + patchSquareFeet
      return w > 0 ? w : jobSquareFeet
    }
    return installSquareFeet + patchSquareFeet
  }
  if (settings) {
    const owned = areasOwningMaterial(
      line.materialId,
      areas,
      defaultJobType,
      settings,
    )
    if (owned.length > 0) return sumFloorSqFt(owned)
  }
  if (!isBlankAspect(line.aspectId)) {
    return sumFloorSqFt(areasForAspect(line.aspectId!, areas, defaultJobType))
  }
  return jobSquareFeet
}

/**
 * Sq ft pool for worksheet auto-hours (per-area then add).
 * 1) Rooms whose profile lists this category
 * 2) Else rooms matching the line's job-type aspect (ISF sanding stays on ISF)
 * 3) Shared overhead once for the job
 * 4) Else legacy kind pools (recoat-only rooms excluded from full sand/finish)
 */
export function laborPoolSqFtForScopedItem(
  item: LineItem,
  areas: Area[],
  defaultJobType: string,
  fallbackJobSqFt: number,
  settings?: Settings,
): number {
  if (item.autoStairHours) return 0
  if (!item.autoHours) return fallbackJobSqFt

  const kind = classifyWorksheetLaborKind(item.category)
  if (kind === 'stair') return 0
  if (kind === 'shared') {
    return (
      sumFloorSqFt(sharedFloorAreas(areas, defaultJobType)) || fallbackJobSqFt
    )
  }

  if (settings) {
    const owned = areasOwningCategory(
      item.category,
      areas,
      defaultJobType,
      settings,
    )
    if (owned.length > 0) return sumFloorSqFt(owned)
  }

  // Honor aspect tags the same way materials do — sanding on
  // "Install, Sand and Finish" must not pick up Clean/Re-Coat sq ft.
  if (!isBlankAspect(item.aspectId)) {
    return sumFloorSqFt(areasForAspect(item.aspectId!, areas, defaultJobType))
  }

  return laborPoolSqFtByKind(item, areas, defaultJobType, fallbackJobSqFt)
}

/** @deprecated Prefer resolveMaterialLineSqFt; kept for aspect helpers. */
export function floorSqFtForAspect(
  aspectId: string,
  areas: Area[],
  defaultJobType: string,
): number {
  return sumFloorSqFt(areasForAspect(aspectId, areas, defaultJobType))
}

export function floorSqFtForMaterialProfiles(
  materialId: string,
  areas: Area[],
  defaultJobType: string,
  settings: Settings,
): number | null {
  const owned = areasOwningMaterial(
    materialId,
    areas,
    defaultJobType,
    settings,
  )
  if (
    !profileHasSelections(getJobTypeProfile(settings, defaultJobType)) &&
    !areas.some((a) =>
      profileHasSelections(
        getJobTypeProfile(settings, areaJobType(a, defaultJobType)),
      ),
    )
  ) {
    return null
  }
  // Owned empty but material is in some profile on the job → 0; not in any → null
  const anyProfileHas = [defaultJobType, ...areas.map((a) => areaJobType(a, defaultJobType))]
    .some((jt) => {
      const p = getJobTypeProfile(settings, jt)
      return profileHasSelections(p) && p!.materialIds.includes(materialId)
    })
  if (!anyProfileHas) return null
  return sumFloorSqFt(owned)
}
