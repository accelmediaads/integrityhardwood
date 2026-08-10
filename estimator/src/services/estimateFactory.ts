import type {
  Area,
  AreaType,
  Estimate,
  JobInfo,
  LineItem,
  MaterialLine,
} from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { lineItemHours, lineItemMaterials } from './calc'
import { laborPoolSqFtForScopedItem } from './materialPools'
import { createDefaultBid } from './bidLines'
import { resolveJobTypeSeeding } from './jobTypeProfile'
import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import {
  buildDefaultJobAspects,
  defaultAspectIdForCategory,
  defaultAspectIdForMaterial,
} from './jobAspects'
import { EMPTY_STAIR_PARTS } from './stairMaterials'
import { createId } from '../utils/id'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function lineItemsFromSettings(settings: Settings): LineItem[] {
  return settings.categories.map((cat) => ({
    id: createId('li'),
    category: cat.name,
    description: cat.description ?? '',
    bidDescription: cat.name,
    hours: cat.defaultHours,
    hoursPer1000SqFt: cat.hoursPer1000SqFt,
    autoHours: cat.autoHours,
    hoursPerStair: cat.hoursPerStair ?? settings.hoursPerStair,
    autoStairHours: cat.autoStairHours ?? false,
    // A 0 rate in Settings means "unset" — fall back to the default rate.
    hourlyRate: cat.hourlyRate || settings.defaultHourlyRate,
    materials: cat.defaultMaterials,
    materialsPerSqFt: cat.materialsPerSqFt,
    autoMaterials: cat.autoMaterials,
    aspectId: defaultAspectIdForCategory(cat.name) || undefined,
  }))
}

/**
 * Restores each worksheet line's hours to its Settings category defaults
 * (matched by category name). Lines with no matching category, rates, and
 * materials are left untouched. Auto flags are restored too, so auto lines
 * resume sizing from sq ft / stairs on the next sync.
 */
export function resetLineItemHoursToDefaults(
  lineItems: LineItem[],
  settings: Settings,
): LineItem[] {
  return lineItems.map((item) => {
    const cat = settings.categories.find(
      (c) =>
        c.name.trim().toLowerCase() === item.category.trim().toLowerCase(),
    )
    if (!cat) return item
    return {
      ...item,
      hours: cat.defaultHours,
      hoursPer1000SqFt: cat.hoursPer1000SqFt,
      autoHours: cat.autoHours,
      hoursPerStair: cat.hoursPerStair ?? settings.hoursPerStair,
      autoStairHours: cat.autoStairHours ?? false,
    }
  })
}

/** Writes auto-calculated hours and materials onto worksheet lines. */
export function syncWorksheetAutoFields(
  lineItems: LineItem[],
  jobSquareFeet: number,
  stairRises = 0,
  areas: Area[] = [],
  defaultJobType = '',
  defaultHoursPerStair = 0,
  settings?: Settings,
): LineItem[] {
  return lineItems.map((item) => {
    let next = item
    // Stair-named lines that are still on sq-ft auto should size from rises
    // instead. Leave intentionally manual lines (both autos off) alone.
    if (
      classifyWorksheetLaborKind(item.category) === 'stair' &&
      item.autoHours &&
      !item.autoStairHours
    ) {
      next = {
        ...item,
        autoStairHours: true,
        autoHours: false,
        hoursPerStair:
          item.hoursPerStair > 0 ? item.hoursPerStair : defaultHoursPerStair,
      }
    }

    const poolSqFt = laborPoolSqFtForScopedItem(
      next,
      areas,
      defaultJobType,
      jobSquareFeet,
      settings,
    )
    const hours =
      next.autoStairHours || next.autoHours
        ? lineItemHours(next, poolSqFt, stairRises)
        : next.hours
    const materials = next.autoMaterials
      ? lineItemMaterials(next, jobSquareFeet)
      : next.materials
    if (
      hours === next.hours &&
      materials === next.materials &&
      next === item
    ) {
      return item
    }
    return { ...next, hours, materials }
  })
}

export function createEstimate(settings: Settings): Estimate {
  const now = Date.now()
  const jobType = settings.jobTypes[0] ?? ''
  const job: JobInfo = {
    jobType,
    squareFeet: 0,
    floorType: '',
    description: '',
    notes: '',
  }
  const { lineItems, materials } = resolveJobTypeSeeding(settings, jobType)
  return {
    id: createId('est'),
    status: 'draft',
    customer: {
      name: '',
      address: '',
      city: '',
      state: '',
      zip: '',
      phone: '',
      email: '',
    },
    dates: {
      estimateDate: todayIso(),
      startDate: '',
      completionDate: '',
    },
    job,
    lineItems,
    materials,
    omittedMaterialIds: [],
    omittedCategoryKeys: [],
    omittedAspectIds: [],
    stairParts: { ...EMPTY_STAIR_PARTS },
    floorOptions: [],
    acceptedFloorOptionId: undefined,
    acceptedFinishMaterialId: undefined,
    bidFinishMaterialIds: [],
    jobAspects: buildDefaultJobAspects(),
    jobAspectGroups: [],
    areas: [],
    areaHourlyRate: settings.defaultHourlyRate,
    areaRates: {
      hoursPer100SqFt: settings.hoursPer100SqFt,
      hoursPerStair: settings.hoursPerStair,
      hoursPerLanding: settings.hoursPerLanding,
    },
    wasteFactor: settings.wasteFactor,
    weaves: 0,
    hoursPerWeave: settings.hoursPerWeave,
    complexity: 0,
    taxRate: settings.taxRate,
    markupRate: 0,
    minimumCharge: settings.minimumCharge,
    tripFee: 0,
    bid: createDefaultBid(settings),
    photos: [],
    files: [],
    lastFollowedUpAt: undefined,
    followUpNote: '',
    extendedFollowUp: undefined,
    futureNotes: '',
    createdAt: now,
    updatedAt: now,
    syncVersion: 1,
  }
}

export function duplicateEstimate(source: Estimate): Estimate {
  const now = Date.now()
  return {
    ...structuredClone(source),
    id: createId('est'),
    status: 'draft',
    customer: {
      ...source.customer,
      name: source.customer.name ? `${source.customer.name} (copy)` : '',
    },
    lineItems: source.lineItems.map((item) => ({ ...item, id: createId('li') })),
    ...(() => {
      const areaIdMap = new Map<string, string>()
      for (const area of source.areas) areaIdMap.set(area.id, createId('area'))
      return {
        areas: source.areas.map((area) => ({
          ...area,
          id: areaIdMap.get(area.id)!,
          parentId: area.parentId ? areaIdMap.get(area.parentId) : undefined,
        })),
        materials: cloneMaterialLines(source.materials).map((line) => ({
          ...line,
          areaId: line.areaId ? areaIdMap.get(line.areaId) : undefined,
        })),
      }
    })(),
    photos: source.photos.map((photo) => ({
      ...photo,
      id: createId('photo'),
    })),
    files: (source.files ?? []).map((file) => ({
      ...file,
      id: createId('file'),
    })),
    lastFollowedUpAt: undefined,
    followUpNote: '',
    extendedFollowUp: source.extendedFollowUp
      ? {
          ...source.extendedFollowUp,
          completedAt: undefined,
        }
      : undefined,
    futureNotes: source.futureNotes ?? '',
    acceptedFloorOptionId: undefined,
    acceptedFinishMaterialId: undefined,
    bidFinishMaterialIds: [],
    acceptance: undefined,
    createdAt: now,
    updatedAt: now,
    syncVersion: 1,
  }
}

/** Re-ids material lines while preserving auto-adhesive links. */
function cloneMaterialLines(lines: MaterialLine[]): MaterialLine[] {
  const idMap = new Map<string, string>()
  lines.forEach((line) => idMap.set(line.id, createId('mat')))
  return lines.map((line) => ({
    ...line,
    id: idMap.get(line.id)!,
    sourceLineId: line.sourceLineId
      ? idMap.get(line.sourceLineId)
      : undefined,
  }))
}

function materialLineFromDef(def: MaterialDef): MaterialLine {
  return {
    id: createId('mat'),
    materialId: def.id,
    name: def.name,
    category: def.category,
    unit: def.unit,
    unitPrice: def.unitPrice,
    coverageSqFt: def.coverageSqFt,
    coats: def.coats > 0 ? def.coats : 1,
    widthIn: def.widthIn,
    supplier: def.supplier,
    autoQuantity: true,
    quantity: 1,
    aspectId: defaultAspectIdForMaterial(def.category) || undefined,
  }
}

/**
 * Builds the material line(s) added when a catalog item is selected. Lumber
 * wider than the adhesive threshold also yields an auto-added adhesive line.
 */
export function materialLinesForDef(
  def: MaterialDef,
  settings: Settings,
  opts?: { areaId?: string; patchAuto?: boolean },
): MaterialLine[] {
  const main = materialLineFromDef(def)
  if (opts?.areaId) main.areaId = opts.areaId
  if (opts?.patchAuto) main.patchAuto = true
  const lines = [main]

  const needsAdhesive =
    def.category === 'lumber' && def.widthIn > settings.adhesiveWidthThresholdIn
  if (needsAdhesive) {
    const adhesiveDef =
      settings.materialCatalog.find((m) => m.id === def.adhesiveId) ??
      settings.materialCatalog.find((m) => m.category === 'adhesive')
    if (adhesiveDef) {
      const adhesive = materialLineFromDef(adhesiveDef)
      adhesive.autoAdded = true
      adhesive.sourceLineId = main.id
      if (opts?.areaId) adhesive.areaId = opts.areaId
      if (opts?.patchAuto) adhesive.patchAuto = true
      lines.push(adhesive)
    }
  }
  return lines
}

export function createArea(type: AreaType): Area {
  const defaultName =
    type === 'room' ? 'Room' : type === 'closet' ? 'Closet' : 'Staircase'
  return {
    id: createId('area'),
    type,
    name: defaultName,
    // Stairs use the Stairs profile so finishes/abrasives size from stair sq ft
    // without pulling in room flooring lumber.
    jobType: type === 'staircase' ? 'Stairs' : '',
    complexity: 0,
    length: type === 'staircase' ? 10 : 10,
    width: type === 'staircase' ? 3 : 10,
    steps: type === 'staircase' ? 12 : 0,
    landings: type === 'staircase' ? 1 : 0,
    landingLength: type === 'staircase' ? 3 : 0,
    landingWidth: type === 'staircase' ? 3 : 0,
  }
}

/** Nested lumber patch inside a room or closet (does not add to floor total). */
export function createPatchArea(
  parent: Area,
  opts?: { lumberMaterialId?: string },
): Area {
  const lumberMaterialId = opts?.lumberMaterialId?.trim()
  return {
    id: createId('area'),
    type: parent.type === 'closet' ? 'closet' : 'room',
    name: 'Patch',
    jobType: 'Patch',
    parentId: parent.id,
    complexity: 0,
    length: 4,
    width: 5,
    steps: 0,
    landings: 0,
    ...(lumberMaterialId ? { lumberMaterialId } : {}),
  }
}

export function createBlankLineItem(hourlyRate: number): LineItem {
  return {
    id: createId('li'),
    category: '',
    description: '',
    bidDescription: '',
    hours: 0,
    hoursPer1000SqFt: 0,
    autoHours: false,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: true,
    aspectId: undefined,
  }
}
