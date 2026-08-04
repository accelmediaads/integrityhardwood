import { classifyWorksheetLaborKind } from '../data/defaultJobTypeProfiles'
import type {
  Area,
  Estimate,
  JobAspect,
  JobAspectGroup,
  LineItem,
  MaterialLine,
} from '../types/estimate'
import { createId } from '../utils/id'
import {
  areaFloorSqFt,
  areaJobType,
  computeTotals,
  round2,
  roundMoney,
} from './calc'
import {
  resolveRoomScenarioTotals,
  type RoomScenarioPriceRow,
} from './roomScenarios'

/** Well-known aspect for carpet / baseboard removal. */
export const DEMO_ASPECT_ID = 'aspect_demo'
/** @deprecated Kept for older estimates; room scenarios no longer use this. */
export const SHARED_ASPECT_ID = 'aspect_shared'
/** Well-known aspect for install, sanding, and finishing. */
export const INSTALL_ASPECT_ID = 'aspect_install'
/** @deprecated Kept for older estimates; room scenarios no longer use this. */
export const REFINISH_ASPECT_ID = 'aspect_refinish'
/** Well-known aspect auto-created when the estimate has a staircase. */
export const STAIRCASE_ASPECT_ID = 'aspect_staircase'

/** Prefix for aspects auto-created from job-type profiles (except well-known ids). */
export const JOB_TYPE_ASPECT_PREFIX = 'aspect_job_'

/**
 * Stable aspect id for a job-type profile name.
 * Install / Refinish keep well-known ids; others use `aspect_job_*`.
 */
export function aspectIdForJobType(jobType: string): string {
  const raw = jobType.trim()
  if (!raw) return INSTALL_ASPECT_ID
  const slug =
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'job'
  if (slug === 'install') return INSTALL_ASPECT_ID
  if (slug === 'refinish') return REFINISH_ASPECT_ID
  return `${JOB_TYPE_ASPECT_PREFIX}${slug}`
}

/** True when this aspect id is managed from a job-type profile. */
export function isJobTypeProfileAspectId(aspectId: string): boolean {
  if (
    aspectId === INSTALL_ASPECT_ID ||
    aspectId === REFINISH_ASPECT_ID ||
    aspectId === SHARED_ASPECT_ID
  ) {
    return true
  }
  return aspectId.startsWith(JOB_TYPE_ASPECT_PREFIX)
}

export function buildJobTypeAspect(
  jobType: string,
  existing: JobAspect[],
  options: { optional?: boolean } = {},
): JobAspect {
  const maxOrder = existing.reduce((max, a) => Math.max(max, a.sortOrder), -1)
  const label = jobType.trim() || 'Job'
  const optional = Boolean(options.optional)
  return normalizeJobAspect({
    id: aspectIdForJobType(jobType),
    label,
    description: `${label} work`,
    includes: [`${label} scope`],
    // Secondary job types (e.g. Clear Recoat on an Install job) are optional so
    // their tagged labor/materials price as a delta add-on package.
    optional,
    included: true,
    sortOrder: maxOrder + 1,
  })
}

export interface AspectPriceRow {
  id: string
  label: string
  description: string
  includes: string[]
  optional: boolean
  included: boolean
  groupId?: string
  /** Contribution to the full-scope grand total (markup/tax allocated via delta). */
  amount: number
  /**
   * Floor sq ft owned by this aspect. `null` for staircase (rises, not sq ft)
   * and other packages that should not show area on the bid.
   */
  squareFeet: number | null
}

export interface AspectGroupView {
  id: string | null
  label: string
  sortOrder: number
  aspects: AspectPriceRow[]
}

export interface AspectPackageTotals {
  aspects: AspectPriceRow[]
  /** Aspects nested under named groups (ungrouped last when groups exist). */
  groups: AspectGroupView[]
  /** Grand total with every aspect (full scope of work). */
  fullScopeTotal: number
  /**
   * Required aspects + optional aspects marked "Included by default".
   * Unchecked optionals are omitted from this package figure only.
   */
  defaultPackageTotal: number
  /** Grand total with only required aspects (every optional omitted). */
  requiredOnlyTotal: number
  /** True when the bid should list work packages (any aspects present). */
  showAspectPricing: boolean
}

/** One customer-facing option from room job types (Install / Refinish / Both). */
export type ScenarioPriceRow = RoomScenarioPriceRow

export interface ScenarioPackageTotals {
  /** True when the job has Install rooms and Refinish rooms to compare. */
  showScenarioPricing: boolean
  installAreaIds: string[]
  refinishAreaIds: string[]
  scenarios: ScenarioPriceRow[]
  installAloneTotal: number
  refinishAloneTotal: number
  combinedTotal: number
}

/** Non-empty include lines for bid / PDF display. */
export function aspectIncludeItems(
  aspect: Pick<JobAspect, 'includes' | 'description'>,
): string[] {
  const fromList = (aspect.includes ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
  if (fromList.length > 0) return fromList
  const description = (aspect.description ?? '').trim()
  return description ? [description] : []
}

export function normalizeJobAspectGroup(group: JobAspectGroup): JobAspectGroup {
  const rawLabel = group.label ?? ''
  return {
    id: group.id || createId('agroup'),
    // Keep spaces while typing; only replace when the label is blank/whitespace.
    label: rawLabel.trim() ? rawLabel : 'Untitled group',
    sortOrder: Number.isFinite(group.sortOrder) ? group.sortOrder : 0,
  }
}

/** Normalize includes / description for stored or partial aspect data. */
export function normalizeJobAspect(aspect: JobAspect): JobAspect {
  const description = (aspect.description ?? '').trim()
  // Preserve empty draft rows while editing; migrate description → includes only
  // when the field was never set (older estimates).
  const includes =
    aspect.includes == null
      ? description
        ? [description]
        : []
      : aspect.includes.map((item) => (item == null ? '' : String(item)))
  const filled = includes.map((item) => item.trim()).filter(Boolean)
  const groupId = aspect.groupId?.trim() || undefined
  const rawLabel = aspect.label ?? ''
  return {
    ...aspect,
    // Keep spaces while typing; only replace when the label is blank/whitespace.
    label: rawLabel.trim() ? rawLabel : 'Untitled aspect',
    description: description || (filled.length === 1 ? filled[0] : ''),
    includes,
    optional: Boolean(aspect.optional),
    included: aspect.optional ? Boolean(aspect.included) : true,
    sortOrder: Number.isFinite(aspect.sortOrder) ? aspect.sortOrder : 0,
    groupId,
  }
}

/**
 * Default packages for new estimates: optional Demolition + required Install & finish.
 * Install vs Refinish vs Combined bid options come from room job types, not aspects.
 */
export function buildDefaultJobAspects(): JobAspect[] {
  return [
    {
      id: DEMO_ASPECT_ID,
      label: 'Demolition',
      description: 'Carpet and baseboard removal',
      includes: ['Carpet removal', 'Baseboard removal'],
      optional: true,
      included: true,
      sortOrder: 0,
    },
    {
      id: INSTALL_ASPECT_ID,
      label: 'Install & finish',
      description: 'Flooring installation, sanding, and finishing',
      includes: ['Flooring installation', 'Sanding', 'Finishing'],
      optional: false,
      included: true,
      sortOrder: 1,
    },
  ].map(normalizeJobAspect)
}

export function ensureJobAspectGroups(
  groups: JobAspectGroup[] | undefined,
): JobAspectGroup[] {
  if (!groups?.length) return []
  return groups
    .map(normalizeJobAspectGroup)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}

/** Creates a new aspect group. */
export function createJobAspectGroup(
  partial: Partial<JobAspectGroup> = {},
  existing: JobAspectGroup[] = [],
): JobAspectGroup {
  const maxOrder = existing.reduce(
    (max, g) => Math.max(max, g.sortOrder),
    -1,
  )
  return normalizeJobAspectGroup({
    id: createId('agroup'),
    label: 'New group',
    sortOrder: maxOrder + 1,
    ...partial,
  })
}

/** Creates a new custom job aspect. */
export function createJobAspect(
  partial: Partial<JobAspect> = {},
  existing: JobAspect[] = [],
): JobAspect {
  const maxOrder = existing.reduce(
    (max, a) => Math.max(max, a.sortOrder),
    -1,
  )
  return normalizeJobAspect({
    id: createId('aspect'),
    label: 'New aspect',
    description: '',
    includes: [],
    optional: true,
    included: true,
    sortOrder: maxOrder + 1,
    ...partial,
  })
}

/** True when a worksheet line is stair-rise labor. */
export function isStairWorksheetItem(item: LineItem): boolean {
  if (item.autoStairHours) return true
  return classifyWorksheetLaborKind(item.category) === 'stair'
}

/** True when a material line is auto stair millwork. */
export function isStairMaterialLine(line: MaterialLine): boolean {
  return Boolean(line.stairAuto)
}

/**
 * Maps a worksheet category name to the default aspect.
 * Carpet demo → Demolition; everything else blank (shared across all
 * job-type profiles). Stair rise is tagged by syncStaircaseAspect when stairs exist.
 */
export function defaultAspectIdForCategory(category: string): string {
  const name = category.trim().toLowerCase()
  if (!name) return ''
  if (
    name.includes('carpet demo') ||
    name === 'demo' ||
    name.includes('demolition') ||
    name.includes('baseboard')
  ) {
    return DEMO_ASPECT_ID
  }
  return ''
}

/**
 * Maps a material category to the default aspect.
 * Blank = shared across all job-type profiles.
 */
export function defaultAspectIdForMaterial(_category: string): string {
  return ''
}

/** True when aspect is unset — item spreads across every profile. */
export function isBlankAspect(aspectId: string | undefined): boolean {
  return !aspectId?.trim()
}

/**
 * Resolves an item's aspect for display. Blank stays blank (all profiles);
 * unknown ids fall back to blank rather than forcing Install.
 */
export function resolveAspectId(
  aspectId: string | undefined,
  aspects: JobAspect[],
): string {
  if (isBlankAspect(aspectId)) return ''
  if (aspects.some((a) => a.id === aspectId)) return aspectId!
  return ''
}

/**
 * Ensures aspects exist and are normalized.
 * Missing / undefined → defaults. Explicit empty list is preserved (user cleared).
 */
export function ensureJobAspects(aspects: JobAspect[] | undefined): JobAspect[] {
  if (aspects == null) return buildDefaultJobAspects()
  if (!aspects.length) return []
  return aspects.map(normalizeJobAspect).sort((a, b) => a.sortOrder - b.sortOrder)
}

/**
 * Clears stale groupId references and drops empty groups that no longer exist.
 */
export function syncAspectGroupMembership(
  aspects: JobAspect[],
  groups: JobAspectGroup[],
): { jobAspects: JobAspect[]; jobAspectGroups: JobAspectGroup[] } {
  const groupIds = new Set(groups.map((g) => g.id))
  const jobAspects = aspects.map((a) =>
    a.groupId && !groupIds.has(a.groupId)
      ? { ...a, groupId: undefined }
      : a,
  )
  return {
    jobAspects,
    jobAspectGroups: groups,
  }
}

/**
 * Fills blank aspects only when the category maps to a specific package
 * (Demolition / Staircase). Everything else stays blank = all profiles.
 */
export function assignLineItemAspects(lineItems: LineItem[]): LineItem[] {
  return lineItems.map((item) => {
    if (!isBlankAspect(item.aspectId)) return item
    const next = defaultAspectIdForCategory(item.category)
    return next ? { ...item, aspectId: next } : { ...item, aspectId: undefined }
  })
}

/** Materials default to blank (shared); only fill when a specific mapping exists. */
export function assignMaterialAspects(materials: MaterialLine[]): MaterialLine[] {
  return materials.map((line) => {
    if (!isBlankAspect(line.aspectId)) return line
    const next = defaultAspectIdForMaterial(line.category)
    return next ? { ...line, aspectId: next } : { ...line, aspectId: undefined }
  })
}

/** Stairs job types are covered by the Staircase aspect, not a separate profile row. */
export function isStairsJobTypeName(jobType: string): boolean {
  const n = jobType.trim().toLowerCase()
  return n === 'stairs' || n === 'staircase' || n === 'stair'
}

/** Obsolete auto aspect created from a Stairs job type (duplicate of Staircase). */
export function isObsoleteStairsJobAspectId(aspectId: string): boolean {
  if (aspectId === STAIRCASE_ASPECT_ID) return false
  return (
    aspectId === aspectIdForJobType('Stairs') ||
    aspectId === aspectIdForJobType('Staircase') ||
    aspectId === aspectIdForJobType('stair')
  )
}

function buildStaircaseAspect(existing: JobAspect[]): JobAspect {
  const maxOrder = existing.reduce((max, a) => Math.max(max, a.sortOrder), -1)
  return normalizeJobAspect({
    id: STAIRCASE_ASPECT_ID,
    label: 'Staircase',
    description: 'Stair millwork and stair-rise labor',
    includes: ['Stair millwork', 'Stair-rise labor'],
    optional: true,
    included: true,
    sortOrder: maxOrder + 1,
  })
}

/**
 * When the estimate has a staircase area, ensures a Staircase aspect exists and
 * tags blank stair-rise / stair-auto rows to it — unless the user omitted it.
 * Removes the auto aspect when no staircases remain.
 */
export function syncStaircaseAspect(estimate: Estimate): {
  jobAspects: JobAspect[]
  lineItems: LineItem[]
  materials: MaterialLine[]
} {
  const hasStairs = (estimate.areas ?? []).some((a) => a.type === 'staircase')
  const omitted = new Set(estimate.omittedAspectIds ?? [])
  let aspects = ensureJobAspects(estimate.jobAspects).filter(
    (a) => !isObsoleteStairsJobAspectId(a.id),
  )
  let lineItems = estimate.lineItems ?? []
  let materials = estimate.materials ?? []

  if (hasStairs) {
    if (
      !omitted.has(STAIRCASE_ASPECT_ID) &&
      !aspects.some((a) => a.id === STAIRCASE_ASPECT_ID)
    ) {
      aspects = [...aspects, buildStaircaseAspect(aspects)].sort(
        (a, b) => a.sortOrder - b.sortOrder,
      )
    }
    if (aspects.some((a) => a.id === STAIRCASE_ASPECT_ID)) {
      lineItems = lineItems.map((item) =>
        isStairWorksheetItem(item) && !item.aspectId
          ? { ...item, aspectId: STAIRCASE_ASPECT_ID }
          : item,
      )
      materials = materials.map((line) =>
        isStairMaterialLine(line) && !line.aspectId
          ? { ...line, aspectId: STAIRCASE_ASPECT_ID }
          : line,
      )
    }
  } else if (aspects.some((a) => a.id === STAIRCASE_ASPECT_ID)) {
    aspects = aspects.filter((a) => a.id !== STAIRCASE_ASPECT_ID)
    lineItems = lineItems.map((item) =>
      item.aspectId === STAIRCASE_ASPECT_ID
        ? {
            ...item,
            aspectId: isStairWorksheetItem(item)
              ? undefined
              : defaultAspectIdForCategory(item.category) || undefined,
          }
        : item,
    )
    materials = materials.map((line) =>
      line.aspectId === STAIRCASE_ASPECT_ID
        ? { ...line, aspectId: undefined }
        : line,
    )
  }

  return {
    jobAspects: aspects,
    lineItems: assignLineItemAspects(lineItems),
    materials: assignMaterialAspects(materials),
  }
}

/** True when staircase aspect membership / tagging is out of date. */
export function staircaseAspectNeedsSync(estimate: Estimate): boolean {
  const synced = syncStaircaseAspect(estimate)
  if (synced.jobAspects.length !== (estimate.jobAspects ?? []).length) {
    return true
  }
  const aspectIds = new Set((estimate.jobAspects ?? []).map((a) => a.id))
  if (synced.jobAspects.some((a) => !aspectIds.has(a.id))) return true
  if (
    (estimate.jobAspects ?? []).some(
      (a) => !synced.jobAspects.some((s) => s.id === a.id),
    )
  ) {
    return true
  }
  const lineSig = (items: LineItem[]) =>
    items.map((i) => `${i.id}:${i.aspectId ?? ''}`).join('|')
  const matSig = (items: MaterialLine[]) =>
    items.map((m) => `${m.id}:${m.aspectId ?? ''}`).join('|')
  return (
    lineSig(synced.lineItems) !== lineSig(estimate.lineItems ?? []) ||
    matSig(synced.materials) !== matSig(estimate.materials ?? [])
  )
}

/**
 * Migrates / normalizes aspect fields on an estimate (defaults + auto-tags).
 */
export function normalizeEstimateAspects(estimate: Estimate): {
  jobAspects: JobAspect[]
  jobAspectGroups: JobAspectGroup[]
  lineItems: LineItem[]
  materials: MaterialLine[]
} {
  const groups = ensureJobAspectGroups(estimate.jobAspectGroups)
  const stairSynced = syncStaircaseAspect(estimate)
  const synced = syncAspectGroupMembership(stairSynced.jobAspects, groups)
  return {
    ...synced,
    lineItems: stairSynced.lineItems,
    materials: stairSynced.materials,
  }
}

/**
 * Aspect id that owns an area for package pricing (job-type / staircase).
 * Demolition is line-tagged only — rooms never map to it.
 */
export function aspectIdForArea(
  area: Area,
  defaultJobType: string,
): string {
  if (area.type === 'staircase') return STAIRCASE_ASPECT_ID
  const type = areaJobType(area, defaultJobType)
  if (isStairsJobTypeName(type)) return STAIRCASE_ASPECT_ID
  return aspectIdForJobType(type)
}

/**
 * Floor sq ft for rooms/patches owned by this aspect.
 * Staircase always returns `null` (bid shows rises elsewhere, not sq ft).
 */
export function aspectOwnedFloorSqFt(
  aspectId: string,
  areas: Area[],
  defaultJobType: string,
): number | null {
  if (aspectId === STAIRCASE_ASPECT_ID) return null
  return round2(
    (areas ?? [])
      .filter(
        (area) =>
          area.type !== 'staircase' &&
          aspectIdForArea(area, defaultJobType) === aspectId,
      )
      .reduce((sum, area) => sum + areaFloorSqFt(area), 0),
  )
}

function estimateExcludingAspects(
  estimate: Estimate,
  excludeIds: Set<string>,
): Estimate {
  const defaultJobType = estimate.job?.jobType ?? ''
  // Drop rooms/staircases owned by an excluded job-type aspect so shared
  // labor, lumber, and materials resize — the optional package gets that share.
  const keptAreas = (estimate.areas ?? []).filter((area) => {
    const owner = aspectIdForArea(area, defaultJobType)
    return !excludeIds.has(owner)
  })
  const keptIds = new Set(keptAreas.map((a) => a.id))
  // Nested patches whose parent room was removed go with the parent.
  const areas = keptAreas.filter(
    (area) => !area.parentId || keptIds.has(area.parentId),
  )
  const areaIds = new Set(areas.map((a) => a.id))

  return {
    ...estimate,
    areas,
    lineItems: estimate.lineItems.filter((item) => {
      // Blank = shared across remaining rooms; never dropped with an optional
      // package (cost drops via area resize instead).
      if (isBlankAspect(item.aspectId)) return true
      return !excludeIds.has(item.aspectId!)
    }),
    materials: estimate.materials.filter((line) => {
      if (line.areaId && !areaIds.has(line.areaId)) return false
      if (isBlankAspect(line.aspectId)) return true
      return !excludeIds.has(line.aspectId!)
    }),
    // Weaves / trip fee stay with the remaining package.
  }
}

function taggedEstimate(estimate: Estimate): Estimate {
  const normalized = normalizeEstimateAspects(estimate)
  return {
    ...estimate,
    jobAspects: normalized.jobAspects,
    jobAspectGroups: normalized.jobAspectGroups,
    lineItems: normalized.lineItems,
    materials: normalized.materials,
  }
}

/**
 * Install alone / Refinish alone / Both — driven by each room's job type.
 * Set rooms to Install or Refinish; shared labor sizes from the rooms in each option.
 */
export function resolveScenarioTotals(estimate: Estimate): ScenarioPackageTotals {
  return resolveRoomScenarioTotals(estimate)
}

/** True when the bid should show Install / Refinish / Both scenario prices. */
export function hasScenarioPricing(estimate: Estimate): boolean {
  return resolveScenarioTotals(estimate).showScenarioPricing
}

/** Nest priced aspects under named groups for bid display. */
export function groupAspectRows(
  rows: AspectPriceRow[],
  aspects: JobAspect[],
  groups: JobAspectGroup[],
): AspectGroupView[] {
  const byId = new Map(aspects.map((a) => [a.id, a]))
  const sortedGroups = ensureJobAspectGroups(groups)
  const views: AspectGroupView[] = sortedGroups.map((g) => ({
    id: g.id,
    label: g.label,
    sortOrder: g.sortOrder,
    aspects: [],
  }))
  const ungrouped: AspectPriceRow[] = []

  for (const row of rows) {
    const aspect = byId.get(row.id)
    const groupId = aspect?.groupId
    const bucket = groupId ? views.find((v) => v.id === groupId) : undefined
    if (bucket) bucket.aspects.push(row)
    else ungrouped.push(row)
  }

  const result = views.filter((v) => v.aspects.length > 0)
  if (ungrouped.length > 0) {
    result.push({
      id: null,
      label: sortedGroups.length > 0 ? 'Other' : '',
      sortOrder: Number.MAX_SAFE_INTEGER,
      aspects: ungrouped,
    })
  }
  return result
}

/**
 * Per-aspect bid prices and package totals.
 * Optional aspect amounts are deltas: fullScope − (fullScope without that aspect).
 * Excluding a job-type aspect also drops its rooms so shared labor / materials /
 * lumber resize — the delta includes that package's share, not only tagged lines.
 * `fullScopeTotal` is always the complete job. `defaultPackageTotal` respects
 * "Included by default" (unchecked optionals omitted from that figure only).
 * Required aspects: single package uses required-only total; multiple required
 * packages split that total by excluding each within the required-only scope.
 * Every aspect is listed on the bid (including $0).
 * Prefer {@link resolveScenarioTotals} when the job has Install + Refinish rooms.
 */
export function resolveAspectTotals(
  estimate: Estimate,
  settings?: import('../types/settings').Settings,
): AspectPackageTotals {
  const tagged = taggedEstimate(estimate)
  const aspects = ensureJobAspects(tagged.jobAspects)
  const groups = ensureJobAspectGroups(tagged.jobAspectGroups)

  const fullScopeTotal = computeTotals(tagged, settings).grandTotal
  const optionalIds = new Set(
    aspects.filter((a) => a.optional).map((a) => a.id),
  )
  const omittedFromDefaultIds = new Set(
    aspects
      .filter((a) => a.optional && !a.included)
      .map((a) => a.id),
  )
  const defaultPackageTotal = computeTotals(
    estimateExcludingAspects(tagged, omittedFromDefaultIds),
    settings,
  ).grandTotal

  const requiredScope = estimateExcludingAspects(tagged, optionalIds)
  const requiredOnlyTotal = computeTotals(requiredScope, settings).grandTotal

  const defaultJobType = tagged.job?.jobType ?? ''
  const areas = tagged.areas ?? []

  const toRow = (
    aspect: (typeof aspects)[number],
    amount: number,
    optional: boolean,
  ): AspectPriceRow => ({
    id: aspect.id,
    label: aspect.label,
    description: aspect.description,
    includes: aspectIncludeItems(aspect),
    optional,
    included: optional ? aspect.included : true,
    groupId: aspect.groupId,
    amount,
    squareFeet: aspectOwnedFloorSqFt(aspect.id, areas, defaultJobType),
  })

  const optionalRows: AspectPriceRow[] = aspects
    .filter((a) => a.optional)
    .map((aspect) => {
      const without = computeTotals(
        estimateExcludingAspects(tagged, new Set([aspect.id])),
        settings,
      ).grandTotal
      return toRow(
        aspect,
        roundMoney(Math.max(0, fullScopeTotal - without)),
        true,
      )
    })

  const requiredAspects = aspects.filter((a) => !a.optional)
  const requiredRows: AspectPriceRow[] = requiredAspects.map((aspect) => {
    let amount = requiredOnlyTotal
    if (requiredAspects.length > 1) {
      const without = computeTotals(
        estimateExcludingAspects(requiredScope, new Set([aspect.id])),
        settings,
      ).grandTotal
      amount = roundMoney(Math.max(0, requiredOnlyTotal - without))
    }
    return toRow(aspect, amount, false)
  })

  const rows = [...optionalRows, ...requiredRows].sort((a, b) => {
    const ao = aspects.find((x) => x.id === a.id)?.sortOrder ?? 0
    const bo = aspects.find((x) => x.id === b.id)?.sortOrder ?? 0
    return ao - bo
  })

  // Always show package lines when aspects exist — every aspect gets a price
  // on the bid (including $0 for empty optional packages).
  const showAspectPricing = aspects.length > 0

  return {
    aspects: rows,
    groups: groupAspectRows(rows, aspects, groups),
    fullScopeTotal,
    defaultPackageTotal,
    requiredOnlyTotal,
    showAspectPricing,
  }
}

/** True when the bid should show priced aspect line items. */
export function hasAspectPricing(
  estimate: Estimate,
  settings?: import('../types/settings').Settings,
): boolean {
  return resolveAspectTotals(estimate, settings).showAspectPricing
}

/** Editor view: groups with their aspects, plus an ungrouped bucket. */
export function organizeAspectsForEditor(
  aspects: JobAspect[],
  groups: JobAspectGroup[],
): { group: JobAspectGroup | null; aspects: JobAspect[] }[] {
  const sortedAspects = ensureJobAspects(aspects)
  const sortedGroups = ensureJobAspectGroups(groups)
  const sections: { group: JobAspectGroup | null; aspects: JobAspect[] }[] =
    sortedGroups.map((group) => ({
      group,
      aspects: sortedAspects.filter((a) => a.groupId === group.id),
    }))
  const ungrouped = sortedAspects.filter(
    (a) => !a.groupId || !sortedGroups.some((g) => g.id === a.groupId),
  )
  sections.push({ group: null, aspects: ungrouped })
  return sections
}
