import type { Estimate, MaterialLine } from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { computeTotals } from './calc'
import { resolveMaterialLineCost } from './materialPools'
import { materialLinesForDef } from './estimateFactory'

export interface FinishChoice {
  materialId: string
  name: string
  /** Material cost of this finish on the current job (qty × price). */
  addedPrice: number
  unitPrice: number
  unit: string
  coats: number
}

export interface AcceptFinishResult {
  materials: MaterialLine[]
  acceptedFinishMaterialId: string
  omittedMaterialIds: string[]
}

export interface ClearFinishResult {
  materials: MaterialLine[]
  acceptedFinishMaterialId: undefined
  omittedMaterialIds: string[]
}

/** Topcoat / finish products offered in “Choose finish”. */
export function isFinishProduct(def: MaterialDef): boolean {
  return def.category === 'finish'
}

export function finishCatalog(settings: Settings): MaterialDef[] {
  return settings.materialCatalog
    .filter(isFinishProduct)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
}

function isFinishLine(line: MaterialLine): boolean {
  return line.category === 'finish'
}

/**
 * Materials with finish-category lines swapped to `def`.
 * Leaves sealers, stains, oils, abrasives, lumber, etc. alone.
 */
export function materialsWithFinish(
  estimate: Estimate,
  def: MaterialDef,
  settings: Settings,
): MaterialLine[] {
  const withoutFinish = estimate.materials.filter((line) => !isFinishLine(line))
  return [...withoutFinish, ...materialLinesForDef(def, settings)]
}

/** Cost of applying this finish product on the estimate’s current areas. */
export function finishAddedPrice(
  estimate: Estimate,
  def: MaterialDef,
  settings: Settings,
): number {
  const lines = materialLinesForDef(def, settings)
  const totals = computeTotals({ ...estimate, materials: lines }, settings)
  return lines.reduce(
    (sum, line) =>
      sum +
      resolveMaterialLineCost(
        line,
        estimate.areas,
        estimate.job.jobType,
        totals.jobSquareFeet,
        totals.installSquareFeet,
        totals.patchSquareFeet,
        estimate.wasteFactor,
        settings,
      ),
    0,
  )
}

/** Catalog finishes with added price for this job. */
export function resolveFinishChoices(
  estimate: Estimate,
  settings: Settings,
): FinishChoice[] {
  return finishCatalog(settings).map((def) => ({
    materialId: def.id,
    name: def.name,
    addedPrice: finishAddedPrice(estimate, def, settings),
    unitPrice: def.unitPrice,
    unit: def.unit,
    coats: def.coats > 0 ? def.coats : 1,
  }))
}

/** True when checked finishes should appear on the customer bid. */
export function hasFinishOptionCompare(estimate: Estimate): boolean {
  if (estimate.acceptedFinishMaterialId) return false
  return (estimate.bidFinishMaterialIds?.length ?? 0) >= 1
}

/** Finish options checked for the bid, with added prices. */
export function resolveBidFinishOptions(
  estimate: Estimate,
  settings: Settings,
): FinishChoice[] {
  const checked = new Set(estimate.bidFinishMaterialIds ?? [])
  if (checked.size === 0) return []
  return resolveFinishChoices(estimate, settings).filter((c) =>
    checked.has(c.materialId),
  )
}

/**
 * Load the chosen finish onto Materials, drop other finish products, and
 * omit other finish catalog ids so job-type sync does not re-seed them.
 */
export function acceptFinish(
  estimate: Estimate,
  materialId: string,
  settings: Settings,
): AcceptFinishResult | null {
  const def = settings.materialCatalog.find(
    (m) => m.id === materialId && isFinishProduct(m),
  )
  if (!def) return null

  const materials = materialsWithFinish(estimate, def, settings)
  const otherFinishIds = finishCatalog(settings)
    .map((m) => m.id)
    .filter((id) => id !== def.id)
  const omitted = new Set(estimate.omittedMaterialIds ?? [])
  for (const id of otherFinishIds) omitted.add(id)
  omitted.delete(def.id)

  return {
    materials,
    acceptedFinishMaterialId: def.id,
    omittedMaterialIds: Array.from(omitted),
  }
}

/**
 * Clear the chosen finish: remove finish lines from Materials and clear
 * `acceptedFinishMaterialId`. All finish catalog ids stay omitted so job-type
 * sync does not re-seed them until the user selects again.
 */
export function unacceptFinish(
  estimate: Estimate,
  settings: Settings,
): ClearFinishResult {
  const materials = estimate.materials.filter((line) => !isFinishLine(line))
  const omitted = new Set(estimate.omittedMaterialIds ?? [])
  for (const def of finishCatalog(settings)) omitted.add(def.id)
  return {
    materials,
    acceptedFinishMaterialId: undefined,
    omittedMaterialIds: Array.from(omitted),
  }
}
