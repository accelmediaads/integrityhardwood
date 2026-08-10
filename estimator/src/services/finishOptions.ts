import type { Estimate, LineItem, MaterialLine } from '../types/estimate'
import type {
  FinishKind,
  FinishSystemBundle,
  MaterialDef,
  Settings,
} from '../types/settings'
import { FINISH_KIND_LABELS } from '../data/defaultFinishSystems'
import { inferFinishKind } from '../data/defaultMaterials'
import { computeTotals } from './calc'
import { materialLinesForDef } from './estimateFactory'
import { categoryKey, lineItemFromCategory } from './jobTypeProfile'
import { resolveMaterialLineCost } from './materialPools'

export interface FinishChoice {
  materialId: string
  name: string
  /** Material cost of this finish (+ companions) on the current job. */
  addedPrice: number
  unitPrice: number
  unit: string
  coats: number
  finishKind?: FinishKind
  finishKindLabel?: string
}

export interface AcceptFinishResult {
  materials: MaterialLine[]
  lineItems: LineItem[]
  acceptedFinishMaterialId: string
  omittedMaterialIds: string[]
  omittedCategoryKeys: string[]
}

export interface ClearFinishResult {
  materials: MaterialLine[]
  acceptedFinishMaterialId: undefined
  omittedMaterialIds: string[]
}

/** Topcoat / finish products offered in “Choose finish” (finishes + oils). */
export function isFinishProduct(def: MaterialDef): boolean {
  const cat = def.category.trim().toLowerCase()
  return cat === 'finish' || cat === 'oil'
}

export function finishCatalog(settings: Settings): MaterialDef[] {
  return settings.materialCatalog
    .filter(isFinishProduct)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function resolveFinishKind(def: MaterialDef): FinishKind | undefined {
  return inferFinishKind(def)
}

function isFinishTopcoatLine(line: MaterialLine): boolean {
  const cat = line.category.trim().toLowerCase()
  return cat === 'finish' || cat === 'oil'
}

function finishBundles(settings: Settings): FinishSystemBundle[] {
  return settings.finishSystemBundles ?? []
}

function bundleForKind(
  settings: Settings,
  kind: FinishKind | undefined,
): FinishSystemBundle | undefined {
  if (!kind) return undefined
  return finishBundles(settings).find((b) => b.kind === kind)
}

/** Category keys controlled by any finish-system bundle. */
export function finishSystemCategoryKeys(settings: Settings): Set<string> {
  const keys = new Set<string>()
  for (const bundle of finishBundles(settings)) {
    for (const name of bundle.categoryNames) keys.add(categoryKey(name))
  }
  return keys
}

/** Companion catalog ids across every finish-system bundle. */
export function allFinishCompanionIds(settings: Settings): Set<string> {
  const ids = new Set<string>()
  for (const bundle of finishBundles(settings)) {
    for (const id of bundle.materialIds) ids.add(id)
  }
  return ids
}

function companionDefsForKind(
  settings: Settings,
  kind: FinishKind | undefined,
  topcoatId: string,
): MaterialDef[] {
  const bundle = bundleForKind(settings, kind)
  if (!bundle) return []
  const catalogById = new Map(settings.materialCatalog.map((m) => [m.id, m]))
  return bundle.materialIds.flatMap((id) => {
    if (id === topcoatId) return []
    const def = catalogById.get(id)
    return def ? [def] : []
  })
}

/**
 * Materials with topcoat swapped to `def` and finish-system companions applied.
 * Leaves abrasives, lumber, stains, etc. alone (except other-family companions).
 */
export function materialsWithFinish(
  estimate: Estimate,
  def: MaterialDef,
  settings: Settings,
): MaterialLine[] {
  const kind = resolveFinishKind(def)
  const companions = companionDefsForKind(settings, kind, def.id)
  const keepCompanionIds = new Set(companions.map((c) => c.id))
  const otherCompanions = allFinishCompanionIds(settings)

  const withoutTopcoatOrOtherCompanions = estimate.materials.filter((line) => {
    if (isFinishTopcoatLine(line)) return false
    if (
      otherCompanions.has(line.materialId) &&
      !keepCompanionIds.has(line.materialId)
    ) {
      return false
    }
    return true
  })

  const present = new Set(
    withoutTopcoatOrOtherCompanions.map((line) => line.materialId),
  )
  const added: MaterialLine[] = [...materialLinesForDef(def, settings)]
  for (const line of added) present.add(line.materialId)

  for (const companion of companions) {
    if (present.has(companion.id)) continue
    for (const line of materialLinesForDef(companion, settings)) {
      added.push(line)
      present.add(line.materialId)
    }
  }

  return [...withoutTopcoatOrOtherCompanions, ...added]
}

/**
 * Worksheet lines specialized for a finish kind: drop other systems' coat
 * lines, omit them from job-type sync, and seed missing categories for this kind.
 */
export function worksheetWithFinishKind(
  estimate: Estimate,
  kind: FinishKind | undefined,
  settings: Settings,
): { lineItems: LineItem[]; omittedCategoryKeys: string[] } {
  const controlled = finishSystemCategoryKeys(settings)
  if (controlled.size === 0) {
    return {
      lineItems: estimate.lineItems,
      omittedCategoryKeys: estimate.omittedCategoryKeys ?? [],
    }
  }

  const keep = new Set(
    (bundleForKind(settings, kind)?.categoryNames ?? []).map(categoryKey),
  )
  const omitted = new Set(
    (estimate.omittedCategoryKeys ?? []).map(categoryKey),
  )

  for (const key of controlled) {
    if (keep.has(key)) omitted.delete(key)
    else omitted.add(key)
  }

  let lineItems = estimate.lineItems.filter((item) => {
    const key = categoryKey(item.category)
    if (!controlled.has(key)) return true
    return keep.has(key)
  })

  const present = new Set(lineItems.map((item) => categoryKey(item.category)))
  for (const name of bundleForKind(settings, kind)?.categoryNames ?? []) {
    const key = categoryKey(name)
    if (!key || present.has(key)) continue
    const cat = settings.categories.find(
      (c) => categoryKey(c.name) === key,
    )
    if (!cat) continue
    lineItems = [
      ...lineItems,
      lineItemFromCategory(cat, settings, estimate.job.jobType),
    ]
    present.add(key)
  }

  return {
    lineItems,
    omittedCategoryKeys: Array.from(omitted),
  }
}

/** Cost of applying this finish (+ companions) on the estimate’s current areas. */
export function finishAddedPrice(
  estimate: Estimate,
  def: MaterialDef,
  settings: Settings,
): number {
  const kind = resolveFinishKind(def)
  const defs = [def, ...companionDefsForKind(settings, kind, def.id)]
  const lines = defs.flatMap((d) => materialLinesForDef(d, settings))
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
  return finishCatalog(settings).map((def) => {
    const finishKind = resolveFinishKind(def)
    return {
      materialId: def.id,
      name: def.name,
      addedPrice: finishAddedPrice(estimate, def, settings),
      unitPrice: def.unitPrice,
      unit: def.unit,
      coats: def.coats > 0 ? def.coats : 1,
      finishKind,
      finishKindLabel: finishKind
        ? FINISH_KIND_LABELS[finishKind]
        : undefined,
    }
  })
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
 * Load the chosen finish onto Materials, apply its finish-system companions
 * and worksheet coat lines, and omit other finishes / systems so job-type
 * sync does not re-seed them.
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

  const kind = resolveFinishKind(def)
  const materials = materialsWithFinish(estimate, def, settings)
  const { lineItems, omittedCategoryKeys } = worksheetWithFinishKind(
    estimate,
    kind,
    settings,
  )

  const otherFinishIds = finishCatalog(settings)
    .map((m) => m.id)
    .filter((id) => id !== def.id)
  const keepCompanions = new Set(
    companionDefsForKind(settings, kind, def.id).map((c) => c.id),
  )
  const omitted = new Set(estimate.omittedMaterialIds ?? [])
  for (const id of otherFinishIds) omitted.add(id)
  for (const id of allFinishCompanionIds(settings)) {
    if (keepCompanions.has(id)) omitted.delete(id)
    else omitted.add(id)
  }
  omitted.delete(def.id)

  return {
    materials,
    lineItems,
    acceptedFinishMaterialId: def.id,
    omittedMaterialIds: Array.from(omitted),
    omittedCategoryKeys,
  }
}

/**
 * Clear the chosen finish: remove finish/oil topcoat lines and clear
 * `acceptedFinishMaterialId`. Companion materials and worksheet coat lines are
 * left as last specialized; all finish catalog ids stay omitted so job-type
 * sync does not re-seed topcoats until the user selects again.
 */
export function unacceptFinish(
  estimate: Estimate,
  settings: Settings,
): ClearFinishResult {
  const materials = estimate.materials.filter(
    (line) => !isFinishTopcoatLine(line),
  )
  const omitted = new Set(estimate.omittedMaterialIds ?? [])
  for (const def of finishCatalog(settings)) omitted.add(def.id)
  return {
    materials,
    acceptedFinishMaterialId: undefined,
    omittedMaterialIds: Array.from(omitted),
  }
}
