import type { Area, LineItem } from '../types/estimate'
import type { CategoryDefault, Settings } from '../types/settings'
import { areaJobType, isNestedPatch, isPatchType } from './calc'
import { categoryKey, getJobTypeProfile } from './jobTypeProfile'
import { createId } from '../utils/id'

export const PATCH_INSTALL_CATEGORY = 'Patch Install'
export const PATCH_INSTALL_CATEGORY_ID = 'cat_patch_install'

export function isPatchInstallCategory(name: string): boolean {
  return /patch\s*install/i.test(name.trim())
}

/** True when the estimate has at least one patch area needing install labor. */
export function estimateHasPatchAreas(
  areas: Area[],
  defaultJobType = '',
): boolean {
  return areas.some(
    (area) =>
      isNestedPatch(area) ||
      isPatchType(areaJobType(area, defaultJobType)),
  )
}

function resolvePatchInstallRates(settings: Settings): {
  hoursPer1000SqFt: number
  hourlyRate: number
} {
  const categories = settings.categories ?? []
  const patchCat = categories.find((c) => isPatchInstallCategory(c.name))
  const installCat =
    categories.find((c) => /flooring\s*install/i.test(c.name)) ??
    categories.find((c) => c.name.trim().toLowerCase() === 'install')

  const hoursPer1000SqFt =
    patchCat?.hoursPer1000SqFt ||
    installCat?.hoursPer1000SqFt ||
    20
  const hourlyRate =
    patchCat?.hourlyRate ||
    installCat?.hourlyRate ||
    settings.defaultHourlyRate ||
    0

  return { hoursPer1000SqFt, hourlyRate }
}

/** Builds the auto worksheet line for patch lumber install. */
export function createPatchInstallLine(settings: Settings): LineItem {
  const { hoursPer1000SqFt, hourlyRate } = resolvePatchInstallRates(settings)
  return {
    id: createId('li'),
    category: PATCH_INSTALL_CATEGORY,
    description: 'Install new wood in patched areas',
    bidDescription: PATCH_INSTALL_CATEGORY,
    hours: 0,
    hoursPer1000SqFt,
    autoHours: true,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    aspectId: undefined,
  }
}

/**
 * True when an active job-type profile lists the Patch Install category
 * (or a category whose name matches Patch Install).
 */
export function profileAllowsPatchInstall(
  settings: Settings,
  jobTypes: string[],
): boolean {
  const categories = settings.categories ?? []
  const patchCatIds = new Set(
    categories.filter((c) => isPatchInstallCategory(c.name)).map((c) => c.id),
  )
  if (patchCatIds.size === 0) {
    // Category may not exist yet — allow by name if any profile lists it
    // after ensurePatchInstallCategory runs.
    patchCatIds.add(PATCH_INSTALL_CATEGORY_ID)
  }
  for (const jobType of jobTypes) {
    const profile = getJobTypeProfile(settings, jobType)
    if (!profile) continue
    for (const id of profile.categoryIds) {
      if (patchCatIds.has(id)) return true
      const cat = categories.find((c) => c.id === id)
      if (cat && isPatchInstallCategory(cat.name)) return true
    }
  }
  return false
}

/**
 * Adds Patch Install when patch areas exist and an active profile lists it;
 * removes it when no patches remain. Hours auto-size from patch sq ft.
 * Skips re-adding when the user omitted the Patch Install category.
 */
export function syncPatchInstallLines(
  lineItems: LineItem[],
  areas: Area[],
  settings: Settings,
  defaultJobType = '',
  omittedCategoryKeys: string[] = [],
): LineItem[] {
  const hasPatches = estimateHasPatchAreas(areas, defaultJobType)
  const jobTypes = [
    defaultJobType,
    ...areas.map((a) => areaJobType(a, defaultJobType)),
  ]
  const allowedByProfile = profileAllowsPatchInstall(settings, jobTypes)
  const needsLine = hasPatches && allowedByProfile
  const existingIndex = lineItems.findIndex((li) =>
    isPatchInstallCategory(li.category),
  )
  const patchKey = categoryKey(PATCH_INSTALL_CATEGORY)
  const omitted = new Set(omittedCategoryKeys.map(categoryKey))

  if (needsLine && existingIndex < 0 && !omitted.has(patchKey)) {
    return [...lineItems, createPatchInstallLine(settings)]
  }

  // Only auto-remove when patches are gone — keep a manually added line
  // even if the profile no longer lists Patch Install.
  if (!hasPatches && existingIndex >= 0) {
    return lineItems.filter((_, i) => i !== existingIndex)
  }

  // Keep rates in sync with settings when the auto line is present.
  if (needsLine && existingIndex >= 0) {
    const { hoursPer1000SqFt, hourlyRate } = resolvePatchInstallRates(settings)
    const existing = lineItems[existingIndex]
    if (
      existing.autoHours &&
      (existing.hoursPer1000SqFt !== hoursPer1000SqFt ||
        (hourlyRate > 0 && existing.hourlyRate === 0))
    ) {
      const next = [...lineItems]
      next[existingIndex] = {
        ...existing,
        hoursPer1000SqFt:
          existing.hoursPer1000SqFt > 0
            ? existing.hoursPer1000SqFt
            : hoursPer1000SqFt,
        hourlyRate: existing.hourlyRate || hourlyRate,
        autoHours: true,
        aspectId: existing.aspectId || undefined,
      }
      return next
    }
  }

  return lineItems
}

/** Default category seed for Patch Install (settings migration). */
export function buildPatchInstallCategory(
  hoursPer1000SqFt = 20,
): CategoryDefault {
  return {
    id: PATCH_INSTALL_CATEGORY_ID,
    name: PATCH_INSTALL_CATEGORY,
    defaultHours: 0,
    hoursPer1000SqFt,
    autoHours: true,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: null,
    defaultMaterials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    description:
      'Auto-added when a room has a nested patch. Hours size from patch sq ft only.',
  }
}

/** Ensures Settings includes the Patch Install category. */
export function ensurePatchInstallCategory(
  categories: CategoryDefault[],
  hoursPer1000SqFt = 20,
): CategoryDefault[] {
  const normalized = categories.map((c) => ({
    ...c,
    hoursPerStair: c.hoursPerStair ?? 0,
    autoStairHours: c.autoStairHours ?? false,
  }))
  if (normalized.some((c) => c.id === PATCH_INSTALL_CATEGORY_ID)) {
    return normalized
  }
  if (normalized.some((c) => isPatchInstallCategory(c.name))) {
    return normalized.map((c) =>
      isPatchInstallCategory(c.name)
        ? {
            ...c,
            id: PATCH_INSTALL_CATEGORY_ID,
            autoHours: true,
            hoursPer1000SqFt: c.hoursPer1000SqFt || hoursPer1000SqFt,
          }
        : c,
    )
  }
  // Prefer install rate when seeding for the first time.
  const install =
    normalized.find((c) => /flooring\s*install/i.test(c.name)) ??
    normalized.find((c) => c.name.trim().toLowerCase() === 'install')
  return [
    ...normalized,
    buildPatchInstallCategory(
      install?.hoursPer1000SqFt || hoursPer1000SqFt,
    ),
  ]
}
