import type { CategoryDefault, JobTypeProfile, MaterialDef } from '../types/settings'
import { STAIR_RISE_CATEGORY_ID } from './defaultCategories'

const ALWAYS = new Set([
  'estimate/office',
  'Estimate/office',
  'delivery',
  'Delivery',
  'drive',
  'Drive',
  'stair rise',
  'Stair per Rise',
])

const INSTALL = new Set([
  ...ALWAYS,
  'sub floor prep',
  'Sub Floor Prep',
  'unload',
  'Unload',
  'install',
  'Flooring Install',
  'load equip.',
  'Load Equipment',
  'vacuum',
  'Vacuum',
  'Baseboard R&R',
  'Carpet Demo',
  'pu280',
  'Pu280',
])

const REFINISH = new Set([
  ...ALWAYS,
  'unload',
  'Unload',
  'load equip.',
  'Load Equipment',
  'vacuum',
  'Vacuum',
  'bm rough',
  'Big Machine Rough Sand',
  'rough edge',
  'Rough Edge',
  'vac and trowel',
  'Vacuum and Trowel',
  'fine bm',
  'Fine Big Machine',
  'fine edge',
  'Fine Edge',
  'm80',
  'Multi-disk 80',
  'm100',
  'Multi-disk 100',
  'm120',
  'Multi-disk 120',
  'palm',
  'Palm Sand',
  'scrape',
  'Scrape Corner',
  'toe kick edge',
  'Toe-kick Edge',
  'stain/seal',
  'Stain/Seal',
  'wp',
  'Water Pop',
  '1st',
  'Finish 1st Coat',
  '2nd',
  'Finish 2nd Coat',
  'final',
  'Finish Final Coat',
  'Clean w/ Buffer',
  'Oil 1st Coat',
  'Oil 2nd Coat',
  'Hand Scrape',
])

const CLEAR_RECOAT = new Set([
  ...ALWAYS,
  'unload',
  'Unload',
  'load equip.',
  'Load Equipment',
  'vacuum',
  'Vacuum',
  'fine bm',
  'Fine Big Machine',
  'm120',
  'Multi-disk 120',
  'palm',
  'Palm Sand',
  'wp',
  'Water Pop',
  '1st',
  'Finish 1st Coat',
  '2nd',
  'Finish 2nd Coat',
  'final',
  'Finish Final Coat',
  'Clean w/ Buffer',
])

const PATCH = new Set([
  ...ALWAYS,
  'patch install',
  'Patch Install',
  'fill knot holes',
  'Fill Knot Holes',
  'swap',
  'Equipment Swap',
  'fine bm',
  'Fine Big Machine',
  'stain/seal',
  'Stain/Seal',
  '1st',
  'Finish 1st Coat',
  'vacuum',
  'Vacuum',
])

/** Stair surface work — finishes/abrasives sized from run + landing sq ft. */
const STAIRS = new Set([
  ...ALWAYS,
  'unload',
  'Unload',
  'load equip.',
  'Load Equipment',
  'vacuum',
  'Vacuum',
  'fine bm',
  'Fine Big Machine',
  'fine edge',
  'Fine Edge',
  'm80',
  'Multi-disk 80',
  'm100',
  'Multi-disk 100',
  'm120',
  'Multi-disk 120',
  'palm',
  'Palm Sand',
  'scrape',
  'Scrape Corner',
  'stain/seal',
  'Stain/Seal',
  'wp',
  'Water Pop',
  '1st',
  'Finish 1st Coat',
  '2nd',
  'Finish 2nd Coat',
  'final',
  'Finish Final Coat',
])


/** How a worksheet category allocates onto measured areas. */
export type WorksheetLaborKind =
  | 'shared'
  | 'install'
  | 'patch'
  | 'refinish'
  | 'stair'

function lowerSet(names: Set<string>): Set<string> {
  return new Set([...names].map((n) => n.toLowerCase()))
}

const INSTALL_LOWER = lowerSet(INSTALL)
const REFINISH_LOWER = lowerSet(REFINISH)

/** Shared overhead that sizes from all floor area once. */
function isSharedLaborName(name: string): boolean {
  if (INSTALL_LOWER.has(name) && REFINISH_LOWER.has(name)) return true
  if (
    name === 'vacuum' ||
    name === 'unload' ||
    name === 'delivery' ||
    name === 'drive'
  ) {
    return true
  }
  if (name.includes('estimate') || name.includes('office')) return true
  // "load equip." / "Load Equipment" — but not sanding/finish work.
  if (name.includes('load') && name.includes('equip')) return true
  return false
}

/** Sanding, screening, stain, and finish coats. */
function isRefinishLaborName(name: string): boolean {
  if (REFINISH_LOWER.has(name)) return true
  // Avoid treating plain "vacuum" as refinish (shared); "vacuum and trowel" is.
  if (name === 'vacuum') return false
  if (name.includes('vacuum') && name.includes('trowel')) return true
  if (name.includes('vac and trowel')) return true

  if (
    name.includes('big machine') ||
    name.includes('bm rough') ||
    name.includes('bm fine') ||
    name.includes('fine bm') ||
    name.includes('fine big') ||
    name.includes('rough edge') ||
    name.includes('fine edge') ||
    name.includes('rough sand') ||
    name.includes('palm') ||
    name.includes('multi-disk') ||
    name.includes('multi disk') ||
    /\bm\s*80\b/.test(name) ||
    /\bm\s*100\b/.test(name) ||
    /\bm\s*120\b/.test(name) ||
    /\bmds?\s*80\b/.test(name) ||
    name.includes('scrape') ||
    name.includes('toe kick') ||
    name.includes('toe-kick') ||
    name.includes('water pop') ||
    name === 'wp' ||
    name.includes('stain') ||
    name.includes('seal') ||
    name.includes('buffer') ||
    name.includes('finish') ||
    /\boil\b/.test(name) ||
    /\b(1st|2nd|final)\b/.test(name) ||
    name.includes('coat')
  ) {
    return true
  }
  return false
}

/** New-wood install / demo / prep lines (full rooms, not patch repairs). */
function isInstallLaborName(name: string): boolean {
  if (INSTALL_LOWER.has(name) && !REFINISH_LOWER.has(name)) return true
  if (name.includes('install')) return true
  if (name.includes('carpet') && name.includes('demo')) return true
  if (name.includes('baseboard')) return true
  if (name.includes('sub floor') || name.includes('subfloor')) return true
  if (name.includes('pu280') || name.includes('adhesive')) return true
  return false
}

/** Patch repair labor — stays on the patch area, not the whole floor. */
function isPatchLaborName(name: string): boolean {
  if (name.includes('patch')) return true
  if (name.includes('knot')) return true
  if (name.includes('swap')) return true
  return false
}

/**
 * Classifies a worksheet category for area labor allocation.
 * Shared = overhead on both install and refinish (split by sq ft).
 * Patch → patch areas only (Patch Install, fill/swap, etc.).
 * Install-only → Install rooms (falls back to patches when none).
 * Refinish-only → refinish areas.
 * Stair rise → staircases by rise count.
 *
 * Matches both seeded short names (`bm rough`) and renamed shop labels
 * (`Big Machine Rough Sand`) so auto hours keep sizing on refinish jobs.
 */
export function classifyWorksheetLaborKind(category: string): WorksheetLaborKind {
  const name = category.trim().toLowerCase()
  if (!name) return 'install'
  if (
    name === 'stair rise' ||
    name.includes('stair rise') ||
    (name.includes('stair') && name.includes('rise')) ||
    name.includes('per rise')
  ) {
    return 'stair'
  }
  if (isSharedLaborName(name)) return 'shared'
  if (isRefinishLaborName(name)) return 'refinish'
  // Patch before install — "Patch Install" contains "install".
  if (isPatchLaborName(name)) return 'patch'
  if (isInstallLaborName(name)) return 'install'
  // Unknown custom lines: treat as shared so they still size from job sq ft
  // on refinish-only and install-only jobs instead of zeroing out.
  return 'shared'
}

function categoryIdsForNames(
  categories: CategoryDefault[],
  names: Set<string>,
): string[] {
  const wanted = [...names].map((n) => n.toLowerCase())
  return categories
    .filter((c) => {
      const cn = c.name.toLowerCase()
      return wanted.some(
        (w) =>
          cn === w ||
          cn.startsWith(`${w} (`) ||
          cn.startsWith(`${w}(`) ||
          // grit / detail suffixes after the base label
          cn.startsWith(`${w} `),
      )
    })
    .map((c) => c.id)
}

function categoryIdsForJobType(
  jobType: string,
  categories: CategoryDefault[],
): string[] {
  const normalized = jobType.toLowerCase()
  if (normalized.includes('refinish') && normalized.includes('install')) {
    return categories.map((c) => c.id)
  }
  // Install, Sand and Finish / Install & finish — install + sand/coat worksheet.
  if (
    normalized.includes('install') &&
    (normalized.includes('sand') || normalized.includes('finish'))
  ) {
    return categoryIdsForNames(
      categories,
      new Set([...INSTALL, ...REFINISH]),
    )
  }
  // Clear Recoat, Clean/Re-Coat, Clean Recoat, etc.
  if (
    normalized.includes('recoat') ||
    normalized.includes('re-coat') ||
    (normalized.includes('clean') && normalized.includes('coat'))
  ) {
    return categoryIdsForNames(categories, CLEAR_RECOAT)
  }
  if (normalized === 'patch' || normalized.includes('patch')) {
    return categoryIdsForNames(categories, PATCH)
  }
  if (
    normalized === 'stairs' ||
    normalized === 'staircase' ||
    normalized === 'stair'
  ) {
    return categoryIdsForNames(categories, STAIRS)
  }
  if (normalized.includes('install')) {
    return categoryIdsForNames(categories, INSTALL)
  }
  if (normalized.includes('refinish')) {
    return categoryIdsForNames(categories, REFINISH)
  }
  // Unknown job types get an empty profile — never invent a full dump.
  return []
}

function materialIdsForJobType(
  jobType: string,
  catalog: MaterialDef[],
): string[] {
  const normalized = jobType.toLowerCase()
  const finishes = catalog.filter((m) => m.category === 'finish')
  const sealers = catalog.filter((m) => m.category === 'sealer')
  const stains = catalog.filter((m) => m.category === 'stain')
  const abrasives = catalog.filter((m) => m.category === 'abrasive')
  const adhesives = catalog.filter((m) => m.category === 'adhesive')

  if (normalized.includes('refinish') && normalized.includes('install')) {
    const fasteners = catalog.filter((m) => m.category === 'fastener')
    return [
      ...finishes.map((m) => m.id),
      ...abrasives.map((m) => m.id),
      ...adhesives.map((m) => m.id),
      ...fasteners.map((m) => m.id),
    ]
  }
  // Install, Sand and Finish — wood fasteners plus typical coating materials.
  if (
    normalized.includes('install') &&
    (normalized.includes('sand') || normalized.includes('finish'))
  ) {
    const fasteners = catalog.filter((m) => m.category === 'fastener')
    return [
      ...adhesives.map((m) => m.id),
      ...fasteners.map((m) => m.id),
      ...finishes.filter((m) => m.autoApply).map((m) => m.id),
      ...abrasives.filter((m) => m.autoApply).map((m) => m.id),
    ]
  }
  // Clear Recoat, Clean/Re-Coat, Clean Recoat, etc. — finishes + screen/pad
  // only (not full sand abrasives).
  if (
    normalized.includes('recoat') ||
    normalized.includes('re-coat') ||
    (normalized.includes('clean') && normalized.includes('coat'))
  ) {
    return [
      ...finishes.filter((m) => /poly|sealer/i.test(m.name)).map((m) => m.id),
      ...sealers.map((m) => m.id),
      ...abrasives
        .filter((m) => /screen|pad|maroon|buff/i.test(m.name))
        .map((m) => m.id),
    ]
  }
  if (normalized === 'patch' || normalized.includes('patch')) {
    const fasteners = catalog.filter((m) => m.category === 'fastener')
    const fillers = catalog.filter((m) => m.category === 'filler')
    return [
      ...stains.map((m) => m.id),
      ...sealers.map((m) => m.id),
      ...finishes.filter((m) => /stain|sealer/i.test(m.name)).map((m) => m.id),
      ...adhesives.map((m) => m.id),
      ...fasteners.map((m) => m.id),
      ...fillers.map((m) => m.id),
    ]
  }
  if (
    normalized === 'stairs' ||
    normalized === 'staircase' ||
    normalized === 'stair'
  ) {
    return [
      ...finishes.map((m) => m.id),
      ...abrasives.map((m) => m.id),
    ]
  }
  if (normalized.includes('install')) {
    const fasteners = catalog.filter((m) => m.category === 'fastener')
    return [...adhesives.map((m) => m.id), ...fasteners.map((m) => m.id)]
  }
  if (normalized.includes('refinish')) {
    return [
      ...finishes.map((m) => m.id),
      ...abrasives.map((m) => m.id),
    ]
  }
  // Unknown job types get an empty profile — never invent a catalog dump.
  return []
}

export function buildDefaultJobTypeProfiles(
  jobTypes: string[],
  categories: CategoryDefault[],
  catalog: MaterialDef[],
): JobTypeProfile[] {
  return jobTypes.map((jobType) => ({
    jobType,
    categoryIds: categoryIdsForJobType(jobType, categories),
    materialIds: materialIdsForJobType(jobType, catalog),
  }))
}

/** Ensures every job-type profile includes the stair-rise worksheet category. */
export function ensureStairRiseInProfiles(
  profiles: JobTypeProfile[],
  categories: CategoryDefault[],
): JobTypeProfile[] {
  const stairId =
    categories.find((c) => c.id === STAIR_RISE_CATEGORY_ID)?.id ??
    categories.find((c) => c.autoStairHours)?.id ??
    categories.find((c) => {
      const n = c.name.toLowerCase()
      return n === 'stair rise' || n === 'stair per rise'
    })?.id
  if (!stairId) return profiles
  return profiles.map((p) =>
    p.categoryIds.includes(stairId)
      ? p
      : { ...p, categoryIds: [...p.categoryIds, stairId] },
  )
}

/** Ensures Patch profiles include glue, nails, and filler from the catalog. */
export function ensurePatchMaterialsInProfiles(
  profiles: JobTypeProfile[],
  catalog: MaterialDef[],
): JobTypeProfile[] {
  const patchIds = materialIdsForJobType('Patch', catalog)
  if (patchIds.length === 0) return profiles
  return profiles.map((p) => {
    if (!/patch/i.test(p.jobType)) return p
    const set = new Set(p.materialIds)
    let changed = false
    for (const id of patchIds) {
      if (!set.has(id)) {
        set.add(id)
        changed = true
      }
    }
    return changed ? { ...p, materialIds: [...set] } : p
  })
}

/** Ensures Install profiles include fasteners (cleats / nails) from the catalog. */
export function ensureInstallFastenersInProfiles(
  profiles: JobTypeProfile[],
  catalog: MaterialDef[],
): JobTypeProfile[] {
  const fastenerIds = catalog
    .filter((m) => m.category === 'fastener')
    .map((m) => m.id)
  if (fastenerIds.length === 0) return profiles
  return profiles.map((p) => {
    const t = p.jobType.toLowerCase()
    if (!t.includes('install')) return p
    const set = new Set(p.materialIds)
    let changed = false
    for (const id of fastenerIds) {
      if (!set.has(id)) {
        set.add(id)
        changed = true
      }
    }
    return changed ? { ...p, materialIds: [...set] } : p
  })
}

/** Ensures every job type has a profile row (empty when newly added). */
export function syncJobTypeProfiles(
  jobTypes: string[],
  profiles: JobTypeProfile[],
): JobTypeProfile[] {
  const byType = new Map(profiles.map((p) => [p.jobType, p]))
  return jobTypes.map(
    (jobType) =>
      byType.get(jobType) ?? { jobType, categoryIds: [], materialIds: [] },
  )
}

/**
 * Ensures the Stairs job type and a seeded profile (finishes / abrasives) exist
 * so staircase areas can size coating materials from run + landing sq ft.
 */
export function ensureStairsJobType(
  jobTypes: string[],
  profiles: JobTypeProfile[],
  categories: CategoryDefault[],
  catalog: MaterialDef[],
): { jobTypes: string[]; jobTypeProfiles: JobTypeProfile[] } {
  const nextTypes = jobTypes.includes('Stairs')
    ? jobTypes
    : [...jobTypes, 'Stairs']
  const synced = syncJobTypeProfiles(nextTypes, profiles)
  const stairsDefaults = buildDefaultJobTypeProfiles(
    ['Stairs'],
    categories,
    catalog,
  )[0]
  const jobTypeProfiles = synced.map((p) => {
    if (p.jobType !== 'Stairs') return p
    if (p.categoryIds.length > 0 || p.materialIds.length > 0) return p
    return stairsDefaults ?? p
  })
  return { jobTypes: nextTypes, jobTypeProfiles }
}
