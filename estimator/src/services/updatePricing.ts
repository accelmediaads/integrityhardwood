import type { Estimate, LineItem, MaterialLine } from '../types/estimate'
import type { Settings } from '../types/settings'
import {
  computeTotals,
  deriveAreaRatesFromWorksheet,
  totalStairRises,
} from './calc'
import { syncWorksheetAutoFields } from './estimateFactory'
import { todayIso } from '../utils/date'

export interface PricingUpdateResult {
  /** Fields to merge via `updateEstimate`. */
  patch: Partial<Estimate>
  materialsUpdated: number
  laborUpdated: number
  /** Material lines with no matching catalog id (left unchanged). */
  orphanMaterials: number
}

function refreshMaterialLine(
  line: MaterialLine,
  settings: Settings,
): { line: MaterialLine; updated: boolean } {
  const def = settings.materialCatalog.find((m) => m.id === line.materialId)
  if (!def) return { line, updated: false }

  const next: MaterialLine = {
    ...line,
    name: def.name,
    category: def.category,
    unit: def.unit,
    unitPrice: def.unitPrice,
    coverageSqFt: def.coverageSqFt,
    coats: def.coats > 0 ? def.coats : 1,
    widthIn: def.widthIn,
    supplier: def.supplier,
    lumberPart: def.lumberPart ?? line.lumberPart,
  }

  const updated =
    next.unitPrice !== line.unitPrice ||
    next.name !== line.name ||
    next.unit !== line.unit ||
    next.coverageSqFt !== line.coverageSqFt ||
    next.coats !== line.coats ||
    next.widthIn !== line.widthIn ||
    next.supplier !== line.supplier ||
    next.category !== line.category

  return { line: next, updated }
}

function refreshLineItem(
  item: LineItem,
  settings: Settings,
): { item: LineItem; updated: boolean } {
  const cat = settings.categories.find((c) => c.name === item.category)
  if (!cat) return { item, updated: false }

  // A 0 rate in Settings means "unset" — fall back to the default rate.
  const hourlyRate = cat.hourlyRate || settings.defaultHourlyRate
  const catAutoHours = cat.autoHours || (cat.autoStairHours ?? false)
  const next: LineItem = {
    ...item,
    hourlyRate,
    hoursPer1000SqFt: cat.hoursPer1000SqFt,
    autoHours: cat.autoHours,
    hoursPerStair: cat.hoursPerStair ?? settings.hoursPerStair,
    autoStairHours: cat.autoStairHours ?? false,
    // Flat hours only when not auto — otherwise syncWorksheet will set them.
    hours: catAutoHours ? item.hours : cat.defaultHours,
    materialsPerSqFt: cat.materialsPerSqFt,
    autoMaterials: cat.autoMaterials,
    // Flat materials only when not auto — otherwise syncWorksheet will set it.
    materials: cat.autoMaterials ? item.materials : cat.defaultMaterials,
    description: item.description || cat.description || item.description,
  }

  const updated =
    next.hourlyRate !== item.hourlyRate ||
    next.hoursPer1000SqFt !== item.hoursPer1000SqFt ||
    next.autoHours !== item.autoHours ||
    next.hoursPerStair !== item.hoursPerStair ||
    next.autoStairHours !== item.autoStairHours ||
    (!catAutoHours && next.hours !== item.hours) ||
    next.materialsPerSqFt !== item.materialsPerSqFt ||
    next.autoMaterials !== item.autoMaterials ||
    (!cat.autoMaterials && next.materials !== item.materials)

  return { item: next, updated }
}

/**
 * Refresh an estimate's snapshotted material and labor prices from current
 * Settings / catalog. Intended for deferred bids past the validity window.
 * Also resets the estimate date to today so the 30-day clock restarts.
 */
export function updateEstimatePricing(
  estimate: Estimate,
  settings: Settings,
): PricingUpdateResult {
  let materialsUpdated = 0
  let orphanMaterials = 0
  const materials = estimate.materials.map((line) => {
    const result = refreshMaterialLine(line, settings)
    if (!settings.materialCatalog.some((m) => m.id === line.materialId)) {
      orphanMaterials += 1
    } else if (result.updated) {
      materialsUpdated += 1
    }
    return result.line
  })

  let laborUpdated = 0
  const refreshedItems = estimate.lineItems.map((item) => {
    const result = refreshLineItem(item, settings)
    if (result.updated) laborUpdated += 1
    return result.item
  })

  const totals = computeTotals(
    { ...estimate, materials, lineItems: refreshedItems },
    settings,
  )
  const lineItems = syncWorksheetAutoFields(
    refreshedItems,
    totals.jobSquareFeet,
    totalStairRises(estimate.areas),
    estimate.areas,
    estimate.job.jobType,
    settings.hoursPerStair,
    settings,
  )

  const areaRates = deriveAreaRatesFromWorksheet(lineItems, {
    hoursPer100SqFt: settings.hoursPer100SqFt,
    hoursPerStair: settings.hoursPerStair,
    hoursPerLanding: settings.hoursPerLanding,
  })

  const patch: Partial<Estimate> = {
    materials,
    lineItems,
    areaHourlyRate: settings.defaultHourlyRate,
    areaRates,
    taxRate: settings.taxRate,
    markupRate: 0,
    minimumCharge: settings.minimumCharge,
    tripFee: 0,
    wasteFactor: settings.wasteFactor,
    hoursPerWeave: settings.hoursPerWeave,
    dates: {
      ...estimate.dates,
      estimateDate: todayIso(),
    },
  }

  return { patch, materialsUpdated, laborUpdated, orphanMaterials }
}
