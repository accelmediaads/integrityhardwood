import type {
  Area,
  Estimate,
  MaterialLine,
  StairPartSelection,
} from '../types/estimate'
import type { MaterialDef } from '../types/settings'
import {
  isFlooringLumber,
  stairPartLabel,
  type StairLumberPart,
} from './lumber'
import { STAIRCASE_ASPECT_ID } from './jobAspects'
import { createId } from '../utils/id'

export interface StairPartCounts {
  treads: number
  risers: number
  bullnoses: number
}

export const EMPTY_STAIR_PARTS: StairPartSelection = {
  treadMaterialId: '',
  riserMaterialId: '',
  bullnoseMaterialId: '',
}

/**
 * Piece counts for one staircase.
 * Example: 12 steps, 1 landing → 10 treads, 12 risers, 2 bullnoses.
 */
export function stairPartCountsForArea(area: Area): StairPartCounts {
  const steps = Math.max(area.steps, 0)
  const landings = Math.max(area.landings, 0)
  const bullnoses = 1 + landings
  const treads = Math.max(0, steps - landings - 1)
  const risers = steps
  return { treads, risers, bullnoses }
}

/** Sums tread / riser / bullnose counts across all staircases on an estimate. */
export function totalStairPartCounts(areas: Area[]): StairPartCounts {
  return areas
    .filter((a) => a.type === 'staircase')
    .reduce(
      (sum, area) => {
        const counts = stairPartCountsForArea(area)
        return {
          treads: sum.treads + counts.treads,
          risers: sum.risers + counts.risers,
          bullnoses: sum.bullnoses + counts.bullnoses,
        }
      },
      { treads: 0, risers: 0, bullnoses: 0 },
    )
}

/** Wood species from the first flooring lumber line on the estimate. */
export function estimateFlooringSpecies(
  estimate: Estimate,
  catalog: MaterialDef[],
): string | null {
  for (const line of estimate.materials) {
    if (line.stairAuto || line.autoAdded) continue
    if (line.category !== 'lumber') continue
    const def = catalog.find((d) => d.id === line.materialId)
    if (def && !isFlooringLumber(def)) continue
    const species = (def?.species ?? line.name).trim()
    if (species) return species
  }
  return null
}

function findStairPartDef(
  catalog: MaterialDef[],
  species: string,
  part: StairLumberPart,
): MaterialDef | undefined {
  return catalog.find(
    (m) =>
      m.category === 'lumber' &&
      m.lumberPart === part &&
      (m.species ?? '').trim() === species,
  )
}

function resolveStairPartDef(
  estimate: Estimate,
  catalog: MaterialDef[],
  part: StairLumberPart,
): MaterialDef | undefined {
  const selection = estimate.stairParts ?? EMPTY_STAIR_PARTS
  const selectedId =
    part === 'tread'
      ? selection.treadMaterialId
      : part === 'riser'
        ? selection.riserMaterialId
        : selection.bullnoseMaterialId

  if (selectedId) {
    const byId = catalog.find(
      (m) => m.id === selectedId && m.lumberPart === part,
    )
    if (byId) return byId
  }

  const species = estimateFlooringSpecies(estimate, catalog)
  if (!species) return undefined
  return findStairPartDef(catalog, species, part)
}

function upsertStairLine(
  existing: MaterialLine | undefined,
  def: MaterialDef,
  quantity: number,
  part: StairLumberPart,
): MaterialLine {
  const qty = Math.max(quantity, 0)
  const label = stairPartLabel(part)
  const species = (def.species ?? '').trim()
  const name = species ? `${species} ${label}` : def.name || label
  if (existing) {
    return {
      ...existing,
      materialId: def.id,
      name,
      unit: def.unit,
      unitPrice:
        existing.materialId === def.id ? existing.unitPrice : def.unitPrice,
      supplier: def.supplier,
      quantity: qty,
      stairAuto: true,
      autoQuantity: false,
      lumberPart: part,
      aspectId: existing.aspectId || STAIRCASE_ASPECT_ID,
    }
  }
  return {
    id: createId('mat'),
    materialId: def.id,
    name,
    category: def.category,
    unit: def.unit,
    unitPrice: def.unitPrice,
    coverageSqFt: 0,
    coats: 1,
    widthIn: 0,
    supplier: def.supplier,
    autoQuantity: false,
    quantity: qty,
    stairAuto: true,
    lumberPart: part,
    aspectId: STAIRCASE_ASPECT_ID,
  }
}

function existingStairLine(
  materials: MaterialLine[],
  catalog: MaterialDef[],
  part: StairLumberPart,
): MaterialLine | undefined {
  return materials.find((m) => {
    if (m.lumberPart === part && m.stairAuto) return true
    if (!m.stairAuto) return false
    const def = catalog.find((d) => d.id === m.materialId)
    return def?.lumberPart === part
  })
}

/**
 * Rebuilds stair millwork lines from staircase areas and the estimate's
 * tread / riser / bullnose picks (or flooring species fallback). Preserves
 * line ids when updating counts; removes stair-auto lines when no staircases
 * remain or no part materials are resolved.
 */
export function syncStairMaterials(
  estimate: Estimate,
  catalog: MaterialDef[],
): MaterialLine[] {
  const withoutStair = estimate.materials.filter((m) => !m.stairAuto)
  const stairAreas = estimate.areas.filter((a) => a.type === 'staircase')
  if (stairAreas.length === 0) return withoutStair

  const counts = totalStairPartCounts(stairAreas)
  const parts: Array<[StairLumberPart, number]> = [
    ['tread', counts.treads],
    ['riser', counts.risers],
    ['bullnose', counts.bullnoses],
  ]

  const stairLines = parts.flatMap(([part, qty]) => {
    if (qty <= 0) return []
    const def = resolveStairPartDef(estimate, catalog, part)
    if (!def) return []
    const omitted = new Set(estimate.omittedMaterialIds ?? [])
    if (omitted.has(def.id)) return []
    return [
      upsertStairLine(
        existingStairLine(estimate.materials, catalog, part),
        def,
        qty,
        part,
      ),
    ]
  })

  return [...withoutStair, ...stairLines]
}

/** True when stair-auto material lines differ from a fresh sync. */
export function stairMaterialsNeedSync(
  estimate: Estimate,
  catalog: MaterialDef[],
): boolean {
  const synced = syncStairMaterials(estimate, catalog)
  const sig = (lines: MaterialLine[]) =>
    lines
      .filter((m) => m.stairAuto)
      .map(
        (m) =>
          `${m.materialId}:${m.quantity}:${m.unitPrice}:${m.lumberPart ?? ''}`,
      )
      .sort()
      .join('|')
  if (sig(synced) !== sig(estimate.materials)) return true
  return synced.length !== estimate.materials.length
}
