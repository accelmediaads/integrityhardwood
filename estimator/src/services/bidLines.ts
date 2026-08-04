import type {
  BidCustomization,
  BidPresentationLine,
  Estimate,
} from '../types/estimate'
import type { BidLineTemplate, Settings } from '../types/settings'
import { buildDefaultBidLines } from '../data/defaultBidLines'
import { createId } from '../utils/id'
import { areaJobType } from './calc'
import {
  INSTALL_ASPECT_ID,
  JOB_TYPE_ASPECT_PREFIX,
  REFINISH_ASPECT_ID,
  STAIRCASE_ASPECT_ID,
} from './jobAspects'

/** Prefix for bid lines auto-created from active job-type profiles. */
export const JOB_TYPE_BID_PREFIX = 'bl_job_'

export interface ResolvedBidLine {
  id: string
  title: string
  description: string
}

/** Stable template id for a job-type bid line. */
export function bidTemplateIdForJobType(jobType: string): string {
  const slug =
    jobType
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'job'
  return `${JOB_TYPE_BID_PREFIX}${slug}`
}

/** True when this bid line is managed from an active job type. */
export function isJobTypeBidLine(line: BidPresentationLine): boolean {
  return Boolean(line.templateId?.startsWith(JOB_TYPE_BID_PREFIX))
}

/** Unique job types on the estimate (overall + each area). */
function jobTypesOnEstimate(estimate: Estimate): string[] {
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
  add(estimate.job.jobType)
  for (const area of estimate.areas ?? []) {
    add(areaJobType(area, estimate.job.jobType))
  }
  return types
}

/** Copies settings bid line templates onto a new estimate. */
export function bidLinesFromSettings(
  templates: BidLineTemplate[] = buildDefaultBidLines(),
): BidPresentationLine[] {
  return templates.map((template) => ({
    id: createId('bl'),
    templateId: template.id,
    title: template.title,
    description: template.description,
  }))
}

/** Seeds bid layout when a new estimate is created. */
export function createDefaultBid(settings: Settings): BidCustomization {
  return {
    terms: '',
    lines: bidLinesFromSettings(settings.bidLines),
  }
}

/** Resolves customer-facing bid lines from estimate layout. */
export function resolveBidLines(estimate: Estimate): ResolvedBidLine[] {
  const { bid } = estimate
  return (bid.lines ?? [])
    .filter((line) => !line.hidden)
    .map((line) => {
      const title = line.title.trim()
      const description = line.description.trim()
      return {
        id: line.id,
        title: title || description || 'Line item',
        description: title ? description : '',
      }
    })
    .filter((line) => line.title !== 'Line item')
}

/**
 * True when a bid line describes the same job-type package as this aspect
 * (so they should be merged on the bid instead of listed twice).
 */
export function bidLineMatchesAspect(
  line: Pick<BidPresentationLine, 'title' | 'templateId'> | ResolvedBidLine,
  aspect: { id: string; label: string },
): boolean {
  const templateId =
    'templateId' in line && typeof line.templateId === 'string'
      ? line.templateId
      : undefined
  if (templateId?.startsWith(JOB_TYPE_BID_PREFIX)) {
    const slug = templateId.slice(JOB_TYPE_BID_PREFIX.length)
    if (aspect.id === `${JOB_TYPE_ASPECT_PREFIX}${slug}`) return true
    if (aspect.id === INSTALL_ASPECT_ID && slug === 'install') return true
    if (aspect.id === REFINISH_ASPECT_ID && slug === 'refinish') return true
    if (
      aspect.id === STAIRCASE_ASPECT_ID &&
      (slug === 'stairs' || slug === 'staircase' || slug === 'stair')
    ) {
      return true
    }
  }
  const title = line.title.trim().toLowerCase()
  const label = aspect.label.trim().toLowerCase()
  if (title && title === label) return true
  if (
    aspect.id === STAIRCASE_ASPECT_ID &&
    (title === 'stairs' || title === 'staircase' || title === 'stair')
  ) {
    return true
  }
  return false
}

/** Bid lines that are not already covered by a priced aspect package. */
export function bidLinesOutsideAspects(
  lines: ResolvedBidLine[],
  aspects: { id: string; label: string }[],
  estimate?: Estimate,
): ResolvedBidLine[] {
  const rawById = new Map(
    (estimate?.bid?.lines ?? []).map((line) => [line.id, line]),
  )
  return lines.filter((line) => {
    const raw = rawById.get(line.id)
    const matchSource = raw ?? line
    return !aspects.some((aspect) => bidLineMatchesAspect(matchSource, aspect))
  })
}

/** Customer-facing description text for an aspect, preferring the matching bid line. */
export function bidDescriptionForAspect(
  aspect: { id: string; label: string; includes: string[]; description: string },
  lines: ResolvedBidLine[],
  estimate?: Estimate,
): { richText: string; bullets: string[] } {
  const rawById = new Map(
    (estimate?.bid?.lines ?? []).map((line) => [line.id, line]),
  )
  const match = lines.find((line) => {
    const raw = rawById.get(line.id)
    return bidLineMatchesAspect(raw ?? line, aspect)
  })
  const richText = (match?.description ?? '').trim()
  if (richText) return { richText, bullets: [] }
  const bullets =
    aspect.includes.length > 0
      ? aspect.includes
      : aspect.description.trim()
        ? [aspect.description.trim()]
        : []
  return { richText: '', bullets }
}

/** Terms printed on the bid: per-estimate override or company default. */
export function resolveBidTerms(
  estimate: Estimate,
  companyTerms: string,
): string {
  return estimate.bid.terms.trim() || companyTerms
}

type LegacyBidLine = Partial<BidPresentationLine> & {
  id: string
  description?: string
  title?: string
}

/**
 * Normalizes persisted bid lines. Legacy lines only had `description`;
 * that value becomes `title` when `title` is missing.
 */
export function normalizeBidLines(
  lines: BidPresentationLine[] | LegacyBidLine[] | undefined,
): BidPresentationLine[] {
  return (lines ?? []).map((line) => {
    const hasTitle = typeof line.title === 'string'
    return {
      id: line.id,
      templateId: line.templateId,
      title: hasTitle ? line.title! : (line.description ?? ''),
      description: hasTitle ? (line.description ?? '') : '',
      hidden: line.hidden,
    }
  })
}

type LegacyBidTemplate = Partial<BidLineTemplate> & {
  id: string
  description?: string
  title?: string
}

/** Normalizes settings bid line templates (same legacy migration as estimate lines). */
export function normalizeBidLineTemplates(
  templates: BidLineTemplate[] | LegacyBidTemplate[] | undefined,
  fallback: BidLineTemplate[] = buildDefaultBidLines(),
): BidLineTemplate[] {
  const source = templates ?? fallback
  return source.map((line) => {
    const hasTitle = typeof line.title === 'string'
    return {
      id: line.id,
      title: hasTitle ? line.title! : (line.description ?? ''),
      description: hasTitle ? (line.description ?? '') : '',
    }
  })
}

/**
 * Ensures one bid worksheet line per active job type (overall + each area).
 * Managed lines use `bl_job_*` template ids; unused ones are removed.
 * Settings / custom lines are preserved after the job-type lines.
 */
export function syncJobTypeBidLines(estimate: Estimate): BidPresentationLine[] {
  const jobTypes = jobTypesOnEstimate(estimate)
  const wanted = new Map(
    jobTypes.map((jt) => [bidTemplateIdForJobType(jt), jt.trim()] as const),
  )

  const existing = normalizeBidLines(estimate.bid?.lines)
  const kept = existing.filter((line) => {
    if (!isJobTypeBidLine(line)) return true
    return Boolean(line.templateId && wanted.has(line.templateId))
  })

  const byTemplate = new Map(
    kept
      .filter((l) => isJobTypeBidLine(l) && l.templateId)
      .map((l) => [l.templateId!, l]),
  )

  const jobLines: BidPresentationLine[] = []
  for (const jobType of jobTypes) {
    const label = jobType.trim()
    const templateId = bidTemplateIdForJobType(label)
    const current = byTemplate.get(templateId)
    if (current) {
      jobLines.push(
        current.title.trim() === label
          ? current
          : { ...current, title: label },
      )
      continue
    }
    // Skip creating if a manual line already uses this title.
    if (
      kept.some(
        (l) =>
          !isJobTypeBidLine(l) &&
          l.title.trim().toLowerCase() === label.toLowerCase(),
      )
    ) {
      continue
    }
    jobLines.push({
      id: createId('bl'),
      templateId,
      title: label,
      description: '',
    })
  }

  const otherLines = kept.filter((l) => !isJobTypeBidLine(l))
  return [...jobLines, ...otherLines]
}

/** True when job-type bid lines need to be created or removed. */
export function jobTypeBidLinesNeedSync(estimate: Estimate): boolean {
  const synced = syncJobTypeBidLines(estimate)
  const current = normalizeBidLines(estimate.bid?.lines)
  if (synced.length !== current.length) return true
  const sig = (lines: BidPresentationLine[]) =>
    lines
      .map((l) => `${l.templateId ?? ''}:${l.title}`)
      .join('|')
  return sig(synced) !== sig(current)
}
