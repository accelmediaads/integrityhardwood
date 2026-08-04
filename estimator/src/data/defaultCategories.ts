import type { CategoryDefault } from '../types/settings'

/**
 * Standard labor categories seeded from the shop's estimating worksheet.
 * Default hours mirror the reference sheet; hourlyRate is null so the global
 * default hourly rate applies unless overridden. Materials default to 0.
 */
const CATEGORY_SEED: Array<[name: string, hours: number]> = [
  ['estimate/office', 1.5],
  ['delivery', 0],
  ['Baseboard R&R', 0],
  ['Carpet Demo', 0],
  ['sub floor prep', 0],
  ['unload', 0.5],
  ['pu280', 0],
  ['install', 0],
  ['swap', 0],
  ['fill knot holes', 0],
  ['bm rough', 1.5],
  ['rough edge', 1.25],
  ['vac and trowel', 1],
  ['fine bm', 1.5],
  ['fine edge', 1],
  ['m80', 1],
  ['m100', 1],
  ['m120', 0.75],
  ['palm', 1],
  ['scrape', 0.25],
  ['toe kick edge', 0.25],
  ['load equip.', 0.75],
  ['vacuum', 0.5],
  ['wp', 1],
  ['stain/seal', 2.5],
  ['1st', 2],
  ['2nd', 4],
  ['final', 0],
  ['drive', 0],
]

export const STAIR_RISE_CATEGORY_ID = 'cat_stair_rise'

/** Worksheet category for stair-rise labor (hours = rate × rises). */
export function buildStairRiseCategory(
  hoursPerStair = 0.25,
): CategoryDefault {
  return {
    id: STAIR_RISE_CATEGORY_ID,
    name: 'stair rise',
    defaultHours: 0,
    hoursPer1000SqFt: 0,
    autoHours: false,
    hoursPerStair,
    autoStairHours: true,
    hourlyRate: null,
    defaultMaterials: 0,
    materialsPerSqFt: 0,
    autoMaterials: true,
    description: 'Labor hours per stair × total stairs on the job (e.g. 12 stairs × 1 hr = 12 hrs)',
  }
}

export function buildDefaultCategories(): CategoryDefault[] {
  const categories = CATEGORY_SEED.map(([name, defaultHours], index) => ({
    id: `cat_${index}_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
    name,
    defaultHours,
    hoursPer1000SqFt: 0,
    autoHours: false,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: null,
    defaultMaterials: 0,
    materialsPerSqFt: 0,
    autoMaterials: true,
    description: '',
  }))
  return [...categories, buildStairRiseCategory()]
}

/** Ensures the stair-rise worksheet category exists (settings migration). */
export function ensureStairRiseCategory(
  categories: CategoryDefault[],
  hoursPerStair = 0.25,
): CategoryDefault[] {
  const normalized = categories.map((c) => ({
    ...c,
    hoursPerStair: c.hoursPerStair ?? 0,
    autoStairHours: c.autoStairHours ?? false,
  }))
  if (normalized.some((c) => c.id === STAIR_RISE_CATEGORY_ID)) {
    return normalized.map((c) =>
      c.id === STAIR_RISE_CATEGORY_ID
        ? {
            ...c,
            autoStairHours: true,
            hoursPerStair: c.hoursPerStair || hoursPerStair,
          }
        : c,
    )
  }
  if (normalized.some((c) => c.name.toLowerCase() === 'stair rise')) {
    return normalized.map((c) =>
      c.name.toLowerCase() === 'stair rise'
        ? {
            ...c,
            id: STAIR_RISE_CATEGORY_ID,
            autoStairHours: true,
            hoursPerStair: c.hoursPerStair || hoursPerStair,
          }
        : c,
    )
  }
  return [...normalized, buildStairRiseCategory(hoursPerStair)]
}
