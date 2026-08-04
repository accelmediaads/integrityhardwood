import type { Area, Estimate, MaterialLine } from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { areaJobType, isNestedPatch, isPatchType } from './calc'
import { materialLinesForDef } from './estimateFactory'
import { isFlooringLumber } from './lumber'

/** Patch areas that can carry their own lumber selection. */
export function patchAreas(
  areas: Area[],
  defaultJobType = '',
): Area[] {
  return areas.filter(
    (a) =>
      a.type !== 'staircase' &&
      (isNestedPatch(a) || isPatchType(areaJobType(a, defaultJobType))),
  )
}

/**
 * Job flooring already chosen: accepted floor option, else the first job-wide
 * flooring lumber line on Materials.
 */
export function resolveJobFlooringMaterialId(
  estimate: Pick<
    Estimate,
    'materials' | 'acceptedFloorOptionId' | 'floorOptions'
  >,
  catalog: MaterialDef[],
): string {
  const acceptedId = estimate.acceptedFloorOptionId?.trim()
  if (acceptedId) {
    const option = (estimate.floorOptions ?? []).find((o) => o.id === acceptedId)
    const materialId = option?.materialId?.trim()
    if (materialId) return materialId
  }

  for (const line of estimate.materials ?? []) {
    if (line.patchAuto || line.stairAuto || line.autoAdded || line.areaId) {
      continue
    }
    if (line.category !== 'lumber') continue
    const def = catalog.find((d) => d.id === line.materialId)
    if (def && !isFlooringLumber(def)) continue
    const id = line.materialId?.trim()
    if (id) return id
  }
  return ''
}

/** Patch lumber pick, falling back to the job's chosen flooring. */
export function effectivePatchLumberId(
  patch: Area,
  jobFlooringMaterialId = '',
): string {
  const own = patch.lumberMaterialId?.trim()
  if (own) return own
  return jobFlooringMaterialId.trim()
}

/**
 * Fills empty patch lumber picks from the job flooring so the picker and
 * Materials stay aligned with the accepted / materials lumber.
 */
export function syncPatchLumberSelections(
  areas: Area[],
  jobFlooringMaterialId: string,
  defaultJobType = '',
): Area[] {
  const jobId = jobFlooringMaterialId.trim()
  if (!jobId) return areas
  let changed = false
  const next = areas.map((area) => {
    const isPatch =
      isNestedPatch(area) ||
      isPatchType(areaJobType(area, defaultJobType))
    if (!isPatch || area.type === 'staircase') return area
    if (area.lumberMaterialId?.trim()) return area
    changed = true
    return { ...area, lumberMaterialId: jobId }
  })
  return changed ? next : areas
}

function patchLumberLinesForArea(
  patch: Area,
  settings: Settings,
  jobFlooringMaterialId = '',
): MaterialLine[] {
  const materialId = effectivePatchLumberId(patch, jobFlooringMaterialId)
  if (!materialId) return []
  const def = settings.materialCatalog.find((m) => m.id === materialId)
  if (!def || def.category !== 'lumber') return []
  return materialLinesForDef(def, settings, {
    areaId: patch.id,
    patchAuto: true,
  })
}

function patchAutoSignature(lines: MaterialLine[]): string {
  return lines
    .filter((l) => l.patchAuto)
    .map(
      (l) =>
        `${l.areaId ?? ''}:${l.materialId}:${l.category}:${l.autoAdded ? 'a' : 'm'}`,
    )
    .sort()
    .join('|')
}

/**
 * Keeps Materials in sync with each patch's lumber pick. Patch lumber and
 * adhesive size from that patch's sq ft via `areaId` on the material line.
 * Empty patch picks inherit the job flooring material when provided.
 * Reuses existing patch-auto line ids when the catalog pick is unchanged.
 */
export function syncPatchLumberMaterials(
  materials: MaterialLine[],
  areas: Area[],
  settings: Settings,
  defaultJobType = '',
  jobFlooringMaterialId = '',
): MaterialLine[] {
  const patches = patchAreas(areas, defaultJobType)
  const manual = materials.filter((m) => !m.patchAuto)
  const existingAuto = materials.filter((m) => m.patchAuto)

  const desired = patches.flatMap((patch) =>
    patchLumberLinesForArea(patch, settings, jobFlooringMaterialId),
  )
  if (patchAutoSignature(desired) === patchAutoSignature(existingAuto)) {
    return materials
  }

  const auto = desired.map((line) => {
    const prior = existingAuto.find(
      (m) =>
        m.areaId === line.areaId &&
        m.materialId === line.materialId &&
        m.category === line.category &&
        Boolean(m.autoAdded) === Boolean(line.autoAdded),
    )
    if (!prior) return line
    return { ...line, id: prior.id, sourceLineId: prior.sourceLineId }
  })

  // Relink adhesive sourceLineId to the reused lumber line id for that patch.
  return [
    ...manual,
    ...auto.map((line) => {
      if (!line.autoAdded || !line.areaId) return line
      const lumber = auto.find(
        (m) =>
          m.areaId === line.areaId &&
          m.category === 'lumber' &&
          !m.autoAdded,
      )
      return lumber ? { ...line, sourceLineId: lumber.id } : line
    }),
  ]
}

export function patchLumberNeedsSync(
  estimate: Estimate,
  settings: Settings,
): boolean {
  const jobFlooringMaterialId = resolveJobFlooringMaterialId(
    estimate,
    settings.materialCatalog,
  )
  const areas = syncPatchLumberSelections(
    estimate.areas,
    jobFlooringMaterialId,
    estimate.job.jobType,
  )
  const synced = syncPatchLumberMaterials(
    estimate.materials,
    areas,
    settings,
    estimate.job.jobType,
    jobFlooringMaterialId,
  )
  return areas !== estimate.areas || synced !== estimate.materials
}
