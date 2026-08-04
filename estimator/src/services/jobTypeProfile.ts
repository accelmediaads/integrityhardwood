import type { Area, Estimate, LineItem, MaterialLine } from '../types/estimate'
import type { JobTypeProfile, Settings } from '../types/settings'
import { createId } from '../utils/id'
import { areaJobType } from './calc'
import {
  aspectIdForJobType,
  buildJobTypeAspect,
  defaultAspectIdForCategory,
  defaultAspectIdForMaterial,
  ensureJobAspects,
  isBlankAspect,
  isJobTypeProfileAspectId,
  isObsoleteStairsJobAspectId,
  isStairsJobTypeName,
  normalizeJobAspect,
  STAIRCASE_ASPECT_ID,
  syncStaircaseAspect,
} from './jobAspects'
import { materialLinesForDef } from './estimateFactory'

export function getJobTypeProfile(
  settings: Settings,
  jobType: string,
): JobTypeProfile | undefined {
  return settings.jobTypeProfiles?.find((p) => p.jobType === jobType)
}

export function profileHasSelections(profile: JobTypeProfile | undefined): boolean {
  if (!profile) return false
  return profile.categoryIds.length > 0 || profile.materialIds.length > 0
}

/**
 * Profile row for seeding — only the configured Settings profile.
 * Empty / missing profiles seed nothing (no invented name-based catalogs).
 */
function resolveProfileForSeeding(
  settings: Settings,
  jobType: string,
): JobTypeProfile | undefined {
  return getJobTypeProfile(settings, jobType)
}

/** Aspect for a profile-seeded row: demo categories win; else the job-type package. */
function aspectIdForProfileSeed(
  category: string,
  jobType: string,
  kind: 'line' | 'material',
): string | undefined {
  if (kind === 'line') {
    const demo = defaultAspectIdForCategory(category)
    if (demo) return demo
  } else {
    const mapped = defaultAspectIdForMaterial(category)
    if (mapped) return mapped
  }
  if (!jobType.trim()) return undefined
  if (isStairsJobTypeName(jobType)) return undefined
  return aspectIdForJobType(jobType)
}

export function lineItemFromCategory(
  cat: Settings['categories'][number],
  settings: Settings,
  jobType?: string,
): LineItem {
  const aspectId = aspectIdForProfileSeed(cat.name, jobType ?? '', 'line')
  return {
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
    aspectId,
  }
}

export function lineItemsFromProfile(
  settings: Settings,
  jobType: string,
): LineItem[] {
  const profile = resolveProfileForSeeding(settings, jobType)
  // No configured categories → nothing to seed (profile-only).
  if (!profile || profile.categoryIds.length === 0) {
    return []
  }

  const categoryById = new Map(settings.categories.map((c) => [c.id, c]))
  return profile.categoryIds
    .map((id) => categoryById.get(id))
    .filter((cat): cat is NonNullable<typeof cat> => cat != null)
    .map((cat) => lineItemFromCategory(cat, settings, jobType))
}

export function materialsFromProfile(
  settings: Settings,
  jobType: string,
): MaterialLine[] {
  const profile = resolveProfileForSeeding(settings, jobType)
  if (!profileHasSelections(profile)) {
    return []
  }

  const catalogById = new Map(settings.materialCatalog.map((m) => [m.id, m]))
  const seen = new Set<string>()
  const lines: MaterialLine[] = []

  for (const id of profile!.materialIds) {
    if (seen.has(id)) continue
    const def = catalogById.get(id)
    if (!def) continue
    seen.add(id)
    // Only the listed catalog id — never auto companions (e.g. adhesive)
    // that were not explicitly checked on the profile.
    const main = materialLinesForDef(def, settings).find(
      (line) => line.materialId === id,
    )
    if (!main) continue
    lines.push({
      ...main,
      aspectId: aspectIdForProfileSeed(main.category, jobType, 'material'),
    })
  }

  return lines
}

/** Merges profile catalog materials with stair-auto lines already on the estimate. */
export function mergeProfileMaterials(
  profileMaterials: MaterialLine[],
  existingMaterials: MaterialLine[],
): MaterialLine[] {
  const stairLines = existingMaterials.filter((m) => m.stairAuto)
  return [...profileMaterials, ...stairLines]
}

export function resolveJobTypeSeeding(
  settings: Settings,
  jobType: string,
  existingMaterials: MaterialLine[] = [],
): { lineItems: LineItem[]; materials: MaterialLine[] } {
  return {
    lineItems: lineItemsFromProfile(settings, jobType),
    materials: mergeProfileMaterials(
      materialsFromProfile(settings, jobType),
      existingMaterials,
    ),
  }
}

/**
 * Unique job types active on the estimate: overall job type plus each area's
 * effective type (so an Install room on a Refinish job still pulls Install).
 */
export function effectiveJobTypesOnEstimate(
  areas: Area[],
  defaultJobType: string,
): string[] {
  const types: string[] = []
  const seen = new Set<string>()
  const add = (raw: string) => {
    const t = raw.trim()
    if (!t) return
    const key = t.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    types.push(t)
  }
  add(defaultJobType)
  for (const area of areas) {
    add(areaJobType(area, defaultJobType))
  }
  return types
}

/** Normalized worksheet category key for omit / presence checks. */
export function categoryKey(name: string): string {
  return name.trim().toLowerCase()
}

/**
 * Adds missing worksheet categories from every active job-type profile.
 * Does not remove lines the user already has.
 * Skips category keys the user has removed (`omittedCategoryKeys`).
 */
export function ensureWorksheetForJobTypes(
  lineItems: LineItem[],
  settings: Settings,
  jobTypes: string[],
  omittedCategoryKeys: string[] = [],
): LineItem[] {
  const present = new Set(lineItems.map((li) => categoryKey(li.category)))
  const omitted = new Set(omittedCategoryKeys.map(categoryKey))
  const added: LineItem[] = []
  for (const jobType of jobTypes) {
    const profile = getJobTypeProfile(settings, jobType)
    // Only union from configured profiles — skip empty / unknown types so
    // ad-hoc names (e.g. "Install, Sand and Finish") don't dump every category.
    if (!profile || profile.categoryIds.length === 0) continue
    for (const item of lineItemsFromProfile(settings, jobType)) {
      const key = categoryKey(item.category)
      if (!key || present.has(key) || omitted.has(key)) continue
      present.add(key)
      added.push(item)
    }
  }
  return added.length > 0 ? [...lineItems, ...added] : lineItems
}

/**
 * Adds missing catalog materials from every active job-type profile.
 * Preserves stair-auto, patch-auto, and manually added lines.
 * Skips catalog ids the user has removed (`omittedMaterialIds`).
 */
export function ensureMaterialsForJobTypes(
  materials: MaterialLine[],
  settings: Settings,
  jobTypes: string[],
  omittedMaterialIds: string[] = [],
): MaterialLine[] {
  const present = new Set(materials.map((m) => m.materialId))
  const omitted = new Set(omittedMaterialIds)
  const added: MaterialLine[] = []
  for (const jobType of jobTypes) {
    const profile = getJobTypeProfile(settings, jobType)
    // Only union from configured profiles — skip empty / unknown types.
    if (!profileHasSelections(profile)) continue
    for (const line of materialsFromProfile(settings, jobType)) {
      if (present.has(line.materialId) || omitted.has(line.materialId)) continue
      present.add(line.materialId)
      added.push(line)
    }
  }
  return added.length > 0 ? [...materials, ...added] : materials
}

/** True when area job types require worksheet categories not yet on the estimate. */
export function worksheetNeedsAreaJobTypeSync(
  lineItems: LineItem[],
  settings: Settings,
  jobTypes: string[],
  omittedCategoryKeys: string[] = [],
): boolean {
  return (
    ensureWorksheetForJobTypes(
      lineItems,
      settings,
      jobTypes,
      omittedCategoryKeys,
    ).length !== lineItems.length
  )
}

/** True when area job types require materials not yet on the estimate. */
export function materialsNeedAreaJobTypeSync(
  materials: MaterialLine[],
  settings: Settings,
  jobTypes: string[],
  omittedMaterialIds: string[] = [],
): boolean {
  return (
    ensureMaterialsForJobTypes(
      materials,
      settings,
      jobTypes,
      omittedMaterialIds,
    ).length !== materials.length
  )
}

/**
 * Assign blank (shared) worksheet/material rows to a job-type aspect when a
 * profile owns them. Shared across primary + add-on → primary. Exclusive to an
 * add-on profile → that aspect (so Clear Recoat prices its own lines).
 */
export function tagBlankItemsFromJobTypeProfiles(
  lineItems: LineItem[],
  materials: MaterialLine[],
  settings: Settings,
  jobTypes: string[],
  primaryJobType: string,
): { lineItems: LineItem[]; materials: MaterialLine[] } {
  const primaryId = aspectIdForJobType(primaryJobType)
  const categoryOwners = new Map<string, string[]>()
  const materialOwners = new Map<string, string[]>()

  for (const jobType of jobTypes) {
    if (isStairsJobTypeName(jobType)) continue
    const aspectId = aspectIdForJobType(jobType)
    for (const item of lineItemsFromProfile(settings, jobType)) {
      const key = categoryKey(item.category)
      if (!key) continue
      const list = categoryOwners.get(key) ?? []
      if (!list.includes(aspectId)) list.push(aspectId)
      categoryOwners.set(key, list)
    }
    for (const line of materialsFromProfile(settings, jobType)) {
      const list = materialOwners.get(line.materialId) ?? []
      if (!list.includes(aspectId)) list.push(aspectId)
      materialOwners.set(line.materialId, list)
    }
  }

  const pickOwner = (owners: string[] | undefined): string | undefined => {
    if (!owners?.length) return undefined
    if (owners.length === 1) return owners[0]
    if (owners.includes(primaryId)) return primaryId
    return owners[0]
  }

  const nextLines = lineItems.map((item) => {
    if (!isBlankAspect(item.aspectId)) return item
    const demo = defaultAspectIdForCategory(item.category)
    if (demo) return { ...item, aspectId: demo }
    const owner = pickOwner(categoryOwners.get(categoryKey(item.category)))
    return owner ? { ...item, aspectId: owner } : item
  })

  const nextMaterials = materials.map((line) => {
    if (!isBlankAspect(line.aspectId)) return line
    if (line.stairAuto) return line
    const owner = pickOwner(materialOwners.get(line.materialId))
    return owner ? { ...line, aspectId: owner } : line
  })

  return { lineItems: nextLines, materials: nextMaterials }
}

function aspectSyncChanged(
  before: Estimate,
  after: {
    jobAspects: NonNullable<Estimate['jobAspects']>
    lineItems: LineItem[]
    materials: MaterialLine[]
    omittedAspectIds?: string[]
  },
): boolean {
  if (after.jobAspects.length !== (before.jobAspects ?? []).length) return true
  const beforeIds = new Set((before.jobAspects ?? []).map((a) => a.id))
  if (after.jobAspects.some((a) => !beforeIds.has(a.id))) return true
  if (
    (before.jobAspects ?? []).some(
      (a) => !after.jobAspects.some((s) => s.id === a.id),
    )
  ) {
    return true
  }
  const aspectMetaChanged = after.jobAspects.some((a) => {
    const prev = (before.jobAspects ?? []).find((b) => b.id === a.id)
    return (
      prev != null &&
      (prev.label !== a.label || prev.optional !== a.optional)
    )
  })
  if (aspectMetaChanged) return true
  if (after.omittedAspectIds != null) {
    const beforeOmitted = [...(before.omittedAspectIds ?? [])].sort().join('|')
    const afterOmitted = [...after.omittedAspectIds].sort().join('|')
    if (beforeOmitted !== afterOmitted) return true
  }
  const lineSig = (items: LineItem[]) =>
    items.map((i) => `${i.id}:${i.aspectId ?? ''}`).join('|')
  const matSig = (items: MaterialLine[]) =>
    items.map((m) => `${m.id}:${m.aspectId ?? ''}`).join('|')
  return (
    lineSig(after.lineItems) !== lineSig(before.lineItems ?? []) ||
    matSig(after.materials) !== matSig(before.materials ?? [])
  )
}

/**
 * Ensures one job aspect per active job-type profile (overall job type + each
 * area's type). Stairs job types are skipped — covered by the Staircase aspect.
 * Honors omittedAspectIds so user deletes stick. Removes managed profile
 * aspects that are no longer in use (keeps Demolition, Staircase, custom).
 */
export function syncJobTypeProfileAspects(
  estimate: Estimate,
  _settings: Settings,
): {
  jobAspects: NonNullable<Estimate['jobAspects']>
  lineItems: LineItem[]
  materials: MaterialLine[]
} {
  const omitted = new Set(estimate.omittedAspectIds ?? [])
  const jobTypes = effectiveJobTypesOnEstimate(
    estimate.areas ?? [],
    estimate.job.jobType,
  ).filter((jt) => !isStairsJobTypeName(jt))
  const wantedIds = new Set(
    jobTypes
      .map(aspectIdForJobType)
      .filter((id) => !omitted.has(id)),
  )

  let aspects = ensureJobAspects(estimate.jobAspects)
  // Do not re-assign blank aspects here — "All profiles" is a user choice and
  // must stick. New lines are tagged at seed time via aspectIdForProfileSeed.
  let lineItems = estimate.lineItems ?? []
  let materials = estimate.materials ?? []

  aspects = aspects.filter((a) => {
    if (isObsoleteStairsJobAspectId(a.id)) return false
    if (omitted.has(a.id)) return false
    if (!isJobTypeProfileAspectId(a.id)) return true
    return wantedIds.has(a.id)
  })

  const primaryAspectId = aspectIdForJobType(estimate.job.jobType)

  for (const jobType of jobTypes) {
    const id = aspectIdForJobType(jobType)
    if (omitted.has(id)) continue
    if (aspects.some((a) => a.id === id)) {
      aspects = aspects.map((a) => {
        if (a.id !== id) return a
        const label = jobType.trim()
        // Keep label in sync with the room job type; leave optional/included
        // alone so the user can mark a secondary package required on the bid.
        if (a.label === label) return a
        return normalizeJobAspect({
          ...a,
          label,
          description: `${label} work`,
        })
      })
      continue
    }
    // Overall job type stays required; other active room types default to
    // optional add-ons (user can uncheck Optional afterward).
    aspects = [
      ...aspects,
      buildJobTypeAspect(jobType, aspects, {
        optional: id !== primaryAspectId,
      }),
    ]
  }
  aspects = aspects.sort((a, b) => a.sortOrder - b.sortOrder)

  // Keep user aspect picks (including blank = All profiles). Only drop tags
  // that point at aspects no longer on the estimate. Stair blanks are filled
  // later by syncStaircaseAspect.
  const aspectIds = new Set(aspects.map((a) => a.id))
  lineItems = lineItems.map((item) => {
    if (!item.aspectId || aspectIds.has(item.aspectId)) return item
    return { ...item, aspectId: undefined }
  })
  materials = materials.map((line) => {
    if (!line.aspectId || aspectIds.has(line.aspectId)) return line
    return { ...line, aspectId: undefined }
  })

  return { jobAspects: aspects, lineItems, materials }
}

/** True when job-type profile aspects / tagging are out of date. */
export function jobTypeProfileAspectsNeedSync(
  estimate: Estimate,
  settings: Settings,
): boolean {
  return aspectSyncChanged(
    estimate,
    syncJobTypeProfileAspects(estimate, settings),
  )
}

/**
 * Job-type profile aspects first, then staircase (stairs win tagging).
 * Clears Staircase from omittedAspectIds when no staircase areas remain so a
 * later stairs add can recreate it.
 */
export function syncEstimateAspects(
  estimate: Estimate,
  settings: Settings,
): {
  jobAspects: NonNullable<Estimate['jobAspects']>
  lineItems: LineItem[]
  materials: MaterialLine[]
  omittedAspectIds: string[]
} {
  const profileSynced = syncJobTypeProfileAspects(estimate, settings)
  const stairSynced = syncStaircaseAspect({
    ...estimate,
    jobAspects: profileSynced.jobAspects,
    lineItems: profileSynced.lineItems,
    materials: profileSynced.materials,
  })
  const hasStairs = (estimate.areas ?? []).some((a) => a.type === 'staircase')
  let omittedAspectIds = estimate.omittedAspectIds ?? []
  if (!hasStairs) {
    omittedAspectIds = omittedAspectIds.filter((id) => id !== STAIRCASE_ASPECT_ID)
  }
  omittedAspectIds = omittedAspectIds.filter(
    (id) => !isObsoleteStairsJobAspectId(id),
  )
  return { ...stairSynced, omittedAspectIds }
}

/** True when any auto aspect membership / tagging is out of date. */
export function estimateAspectsNeedSync(
  estimate: Estimate,
  settings: Settings,
): boolean {
  return aspectSyncChanged(estimate, syncEstimateAspects(estimate, settings))
}
