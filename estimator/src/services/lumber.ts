import type { MaterialDef } from '../types/settings'

/** Suffix used in legacy catalog ids (name is now species-only). */
export const LUMBER_SUFFIX = '(Unfinished Solid)'

/** Known hardwood species in the lumber catalog. Longest first. */
export const LUMBER_SPECIES = [
  'American Cherry',
  'Yellow Birch',
  'White Oak',
  'Red Oak',
  'Hickory',
  'Maple',
  'Ash',
]

/** Grade slugs embedded in mat_rustic_* ids (longest match first). */
const GRADE_SLUGS: Array<[slug: string, grade: string]> = [
  ['character_2_common', 'Character / #2 Common'],
  ['1_common', '#1 Common'],
  ['2_common', '#2 Common'],
  ['1st_grade', '1st Grade'],
  ['2nd_grade', '2nd Grade'],
  ['3rd_grade', '3rd Grade'],
  ['select', 'Select'],
]

const SPECIES_SLUGS = LUMBER_SPECIES.map(
  (s) => [s.replace(/ /g, '_').toLowerCase(), s] as const,
).sort((a, b) => b[0].length - a[0].length)

/**
 * Legacy label used only to keep existing material ids stable in the catalog.
 * Old rows were id'd from "Grade Species Width\" (Unfinished Solid)".
 */
export function lumberLegacyIdLabel(
  species: string,
  grade: string,
  widthIn: number,
): string {
  const base = [grade, species].map((s) => s.trim()).filter(Boolean).join(' ')
  const width = widthIn > 0 ? `${widthIn}" ` : ''
  return `${base ? `${base} ` : ''}${width}${LUMBER_SUFFIX}`.trim()
}

export function lumberMaterialId(
  species: string,
  grade: string,
  widthIn: number,
): string {
  const label = lumberLegacyIdLabel(species, grade, widthIn)
  return `mat_rustic_${label.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`
}

export type StairLumberPart = 'tread' | 'riser' | 'bullnose'

export function stairPartMaterialId(
  species: string,
  part: StairLumberPart,
): string {
  const slug = species.replace(/[^a-z0-9]+/gi, '_').toLowerCase()
  return `mat_stair_${slug}_${part}`
}

export function isFlooringLumber(m: MaterialDef): boolean {
  return m.category === 'lumber' && (!m.lumberPart || m.lumberPart === 'flooring')
}

export function stairPartLabel(part: StairLumberPart): string {
  return part.charAt(0).toUpperCase() + part.slice(1)
}

/** Parse grade, species, and width from a legacy combined lumber name. */
export function parseLegacyLumberName(name: string): {
  species: string
  grade: string
  widthIn: number
} {
  let rest = name.replace(/\s*\(Unfinished Solid\)\s*$/i, '').trim()
  const widthMatch = rest.match(/\s([\d.]+)"\s*$/)
  let widthIn = 0
  if (widthMatch) {
    widthIn = Number(widthMatch[1]) || 0
    rest = rest.slice(0, -widthMatch[0].length).trim()
  }
  for (const sp of LUMBER_SPECIES) {
    if (rest === sp) return { species: sp, grade: '', widthIn }
    if (rest.endsWith(` ${sp}`)) {
      return {
        species: sp,
        grade: rest.slice(0, rest.length - sp.length).trim(),
        widthIn,
      }
    }
  }
  return { species: rest, grade: '', widthIn }
}

/**
 * Parse species, grade, and width from a stable mat_rustic_* catalog id.
 * Used when saved rows only store species in name and left grade empty.
 */
export function parseLegacyLumberId(id: string): {
  species: string
  grade: string
  widthIn: number
} | null {
  if (!id.startsWith('mat_rustic_')) return null

  let slug = id.slice('mat_rustic_'.length).replace(/_unfinished_solid_?$/, '')

  let widthIn = 0
  const decimalWidth = slug.match(/_(\d+)_(\d+)$/)
  if (decimalWidth) {
    widthIn = Number(`${decimalWidth[1]}.${decimalWidth[2]}`)
    slug = slug.slice(0, -decimalWidth[0].length)
  } else {
    const wholeWidth = slug.match(/_(\d+)$/)
    if (wholeWidth && Number(wholeWidth[1]) >= 2 && Number(wholeWidth[1]) <= 10) {
      widthIn = Number(wholeWidth[1])
      slug = slug.slice(0, -wholeWidth[0].length)
    }
  }

  slug = slug.replace(/_+$/, '').replace(/^_+/, '')

  for (const [speciesSlug, speciesName] of SPECIES_SLUGS) {
    if (slug === speciesSlug) {
      return { species: speciesName, grade: '', widthIn }
    }
    const speciesSuffix = `_${speciesSlug}`
    if (slug.endsWith(speciesSuffix)) {
      const gradeSlug = slug.slice(0, slug.length - speciesSuffix.length)
      let grade = ''
      for (const [gSlug, gName] of GRADE_SLUGS) {
        if (gradeSlug === gSlug) {
          grade = gName
          break
        }
      }
      return { species: speciesName, grade, widthIn }
    }
  }

  return null
}

function lumberParsedMeta(m: MaterialDef): {
  species: string
  grade: string
  widthIn: number
} {
  const fromName = parseLegacyLumberName(m.name)
  const fromId = parseLegacyLumberId(m.id)

  if (fromName.grade || fromName.widthIn) return fromName
  if (fromId) return fromId
  return fromName
}

/** Ensures lumber rows use name = species with grade and width in their columns. */
export function normalizeLumberMaterial(
  m: MaterialDef,
  seed?: MaterialDef,
): MaterialDef {
  if (m.category !== 'lumber') return m

  const parsed = lumberParsedMeta(m)

  if (seed) {
    const species =
      (seed.species ?? '').trim() ||
      (m.species ?? '').trim() ||
      parsed.species ||
      ''
    const grade =
      (seed.grade ?? '').trim() ||
      (m.grade ?? '').trim() ||
      parsed.grade ||
      ''
    const widthIn = seed.widthIn || m.widthIn || parsed.widthIn || 0
    return {
      ...m,
      species,
      grade,
      widthIn,
      name: species,
    }
  }

  const species =
    (m.species ?? '').trim() ||
    parsed.species ||
    (m.name.includes(LUMBER_SUFFIX) ? parsed.species : m.name.trim())
  const grade = (m.grade ?? '').trim() || parsed.grade
  const widthIn = (m.widthIn ?? 0) > 0 ? m.widthIn : parsed.widthIn

  return {
    ...m,
    species,
    grade,
    widthIn,
    name: species,
  }
}

/** Formats a width in inches for display (e.g. 2.25 -> "2.25\""). */
export function formatWidth(widthIn: number): string {
  return widthIn > 0 ? `${widthIn}"` : '—'
}

/** Customer-facing label for a lumber line (species, grade, width). */
export function lumberDisplayLabel(
  species: string,
  grade: string,
  widthIn: number,
): string {
  return [species, grade, widthIn > 0 ? `${widthIn}"` : '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ')
}

/** Distinct, sorted list of a lumber attribute across the catalog. */
export function distinctLumberValues(
  lumber: MaterialDef[],
  key: 'species' | 'grade',
): string[] {
  const set = new Set<string>()
  for (const m of lumber) {
    const v = (m[key] ?? '').trim()
    if (v) set.add(v)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

/** Distinct, ascending list of widths present in the lumber catalog. */
export function distinctLumberWidths(lumber: MaterialDef[]): number[] {
  const set = new Set<number>()
  for (const m of lumber) if (m.widthIn > 0) set.add(m.widthIn)
  return Array.from(set).sort((a, b) => a - b)
}
