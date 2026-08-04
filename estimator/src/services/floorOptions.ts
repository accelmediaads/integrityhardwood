import type { Estimate, FloorOption, MaterialLine } from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { computeTotals } from './calc'
import { materialLinesForDef } from './estimateFactory'
import { isFlooringLumber, lumberDisplayLabel } from './lumber'
import { syncStairMaterials } from './stairMaterials'

export interface ResolvedFloorOptionTotal {
  id: string
  materialId: string
  label: string
  grandTotal: number
}

/** Patch applied when the customer picks a floor option after the bid is sent. */
export interface AcceptFloorOptionResult {
  materials: MaterialLine[]
  acceptedFloorOptionId: string
  status: 'accepted'
  job: Estimate['job']
}

/** True when the bid should show a side-by-side floor option comparison. */
export function hasFloorOptionCompare(estimate: Estimate): boolean {
  if (hasChosenLumber(estimate)) return false
  return (estimate.floorOptions?.length ?? 0) >= 2
}

/** True when floor options were offered and the customer must pick one. */
export function requiresLumberChoice(estimate: Estimate): boolean {
  return (estimate.floorOptions?.length ?? 0) >= 1
}

/** True when a floor option has been accepted (lumber loaded onto the job). */
export function hasChosenLumber(estimate: Estimate): boolean {
  if (!estimate.acceptedFloorOptionId) return false
  return (estimate.floorOptions ?? []).some(
    (o) => o.id === estimate.acceptedFloorOptionId,
  )
}

/**
 * Bid may be marked accepted only after lumber is chosen when floor options
 * were offered. Jobs with no floor options can be accepted freely.
 */
export function canMarkBidAccepted(estimate: Estimate): boolean {
  if (!requiresLumberChoice(estimate)) return true
  return hasChosenLumber(estimate)
}

/** Accept lumber on a floor option (any status except declined). */
export function canAcceptFloorOption(estimate: Estimate): boolean {
  return estimate.status !== 'declined'
}

export function floorOptionLabel(
  option: FloorOption,
  catalog: MaterialDef[],
): string {
  const trimmed = option.label?.trim()
  if (trimmed) return trimmed
  const def = catalog.find((m) => m.id === option.materialId)
  if (!def) return 'Floor option'
  return lumberDisplayLabel(def.species ?? def.name, def.grade ?? '', def.widthIn)
}

function isFlooringLine(line: MaterialLine, catalog: MaterialDef[]): boolean {
  if (line.stairAuto || line.autoAdded) return false
  if (line.category !== 'lumber') return false
  const def = catalog.find((d) => d.id === line.materialId)
  return !def || isFlooringLumber(def)
}

/**
 * Materials list with flooring lumber swapped to `def` (plus adhesives),
 * then stair millwork synced to that species.
 */
export function materialsWithFlooringOption(
  estimate: Estimate,
  def: MaterialDef,
  settings: Settings,
): MaterialLine[] {
  const catalog = settings.materialCatalog
  const removedFlooringIds = new Set(
    estimate.materials
      .filter((line) => isFlooringLine(line, catalog))
      .map((line) => line.id),
  )
  const withoutFlooring = estimate.materials.filter(
    (line) =>
      !removedFlooringIds.has(line.id) &&
      !(line.sourceLineId && removedFlooringIds.has(line.sourceLineId)),
  )
  const flooringLines = materialLinesForDef(def, settings)
  const withFlooring = [...withoutFlooring, ...flooringLines]
  return syncStairMaterials(
    { ...estimate, materials: withFlooring },
    catalog,
  )
}

/** Grand totals for each floor option on the estimate (catalog prices). */
export function resolveFloorOptionTotals(
  estimate: Estimate,
  settings: Settings,
): ResolvedFloorOptionTotal[] {
  const options = estimate.floorOptions ?? []
  const catalog = settings.materialCatalog
  return options.flatMap((option) => {
    const def = catalog.find(
      (m) => m.id === option.materialId && isFlooringLumber(m),
    )
    if (!def) return []
    const materials = materialsWithFlooringOption(estimate, def, settings)
    const totals = computeTotals({ ...estimate, materials })
    return [
      {
        id: option.id,
        materialId: option.materialId,
        label: floorOptionLabel(option, catalog),
        grandTotal: totals.grandTotal,
      },
    ]
  })
}

/**
 * Apply a floor option's lumber to materials (adhesives + stair millwork),
 * record the choice, and mark the estimate accepted.
 */
export function acceptFloorOption(
  estimate: Estimate,
  optionId: string,
  settings: Settings,
): AcceptFloorOptionResult | null {
  if (!canAcceptFloorOption(estimate)) return null
  const option = (estimate.floorOptions ?? []).find((o) => o.id === optionId)
  if (!option) return null
  const def = settings.materialCatalog.find(
    (m) => m.id === option.materialId && isFlooringLumber(m),
  )
  if (!def) return null

  const materials = materialsWithFlooringOption(estimate, def, settings)
  const floorType = lumberDisplayLabel(
    def.species ?? def.name,
    def.grade ?? '',
    def.widthIn,
  )
  return {
    materials,
    acceptedFloorOptionId: option.id,
    status: 'accepted',
    job: { ...estimate.job, floorType },
  }
}
