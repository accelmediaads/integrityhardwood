import type { CategoryDefault } from '../types/settings'
import { SHOP_CATEGORIES } from './shopSnapshot/categories'

export const STAIR_RISE_CATEGORY_ID = 'cat_stair_rise'

/**
 * Legacy abbreviated seed names → current shop labels (and hours).
 * Used on settings migrate when categories were reset to old seeds.
 */
const ABBREVIATED_CATEGORY_UPGRADES: Record<
  string,
  Pick<
    CategoryDefault,
    'name' | 'defaultHours' | 'hoursPer1000SqFt' | 'autoHours'
  >
> = Object.fromEntries(
  SHOP_CATEGORIES.flatMap((cat) => {
    const entries: Array<
      [string, (typeof ABBREVIATED_CATEGORY_UPGRADES)[string]]
    > = []
    const legacyById: Record<string, string> = {
      cat_0_estimate_office: 'estimate/office',
      cat_1_delivery: 'delivery',
      cat_2_baseboard_r_r: 'baseboard r&r',
      cat_3_carpet_demo: 'carpet demo',
      cat_4_sub_floor_prep: 'sub floor prep',
      cat_5_unload: 'unload',
      cat_6_pu280: 'pu280',
      cat_7_install: 'install',
      cat_8_swap: 'swap',
      cat_9_fill_knot_holes: 'fill knot holes',
      cat_10_bm_rough: 'bm rough',
      cat_11_rough_edge: 'rough edge',
      cat_12_vac_and_trowel: 'vac and trowel',
      cat_13_fine_bm: 'fine bm',
      cat_14_fine_edge: 'fine edge',
      cat_15_m80: 'm80',
      cat_16_m100: 'm100',
      cat_17_m120: 'm120',
      cat_18_palm: 'palm',
      cat_19_scrape: 'scrape',
      cat_20_toe_kick_edge: 'toe kick edge',
      cat_21_load_equip_: 'load equip.',
      cat_22_vacuum: 'vacuum',
      cat_23_wp: 'wp',
      cat_24_stain_seal: 'stain/seal',
      cat_25_1st: '1st',
      cat_26_2nd: '2nd',
      cat_27_final: 'final',
      cat_28_drive: 'drive',
      cat_stair_rise: 'stair rise',
    }
    const legacy = legacyById[cat.id]
    if (legacy) {
      entries.push([
        legacy,
        {
          name: cat.name,
          defaultHours: cat.defaultHours,
          hoursPer1000SqFt: cat.hoursPer1000SqFt,
          autoHours: cat.autoHours,
        },
      ])
    }
    return entries
  }),
)

/** Worksheet category for stair-rise labor (hours = rate × rises). */
export function buildStairRiseCategory(
  hoursPerStair = 0.5,
): CategoryDefault {
  const base =
    SHOP_CATEGORIES.find((c) => c.id === STAIR_RISE_CATEGORY_ID) ??
    SHOP_CATEGORIES.find((c) => {
      const n = c.name.toLowerCase()
      return n === 'stair rise' || n === 'stair per rise'
    })
  if (!base) {
    return {
      id: STAIR_RISE_CATEGORY_ID,
      name: 'Stair per Rise',
      defaultHours: 2,
      hoursPer1000SqFt: 2,
      autoHours: false,
      hoursPerStair,
      autoStairHours: true,
      hourlyRate: null,
      defaultMaterials: 0,
      materialsPerSqFt: 0,
      autoMaterials: true,
      description:
        'Labor hours per stair rise × total rises on the job (e.g. 12 stairs × 0.5 hr = 6 hrs)',
    }
  }
  return {
    ...base,
    hoursPerStair: hoursPerStair || base.hoursPerStair,
    autoStairHours: true,
  }
}

/** Full shop default worksheet category list (from live settings snapshot). */
export function buildDefaultCategories(): CategoryDefault[] {
  return SHOP_CATEGORIES.map((c) => ({ ...c }))
}

/**
 * Renames abbreviated seed category labels back to shop names / hours.
 * Only touches rows still on a known abbreviated name — custom renames stay.
 */
export function upgradeAbbreviatedCategories(
  categories: CategoryDefault[],
): CategoryDefault[] {
  return categories.map((c) => {
    const key = c.name.trim().toLowerCase()
    const upgrade = ABBREVIATED_CATEGORY_UPGRADES[key]
    if (!upgrade) return c
    return {
      ...c,
      ...upgrade,
      ...(key === 'stair rise' || c.id === STAIR_RISE_CATEGORY_ID
        ? {
            autoStairHours: true,
            hoursPerStair: c.hoursPerStair || 0.5,
          }
        : {}),
    }
  })
}

/** True when at least one category still uses an abbreviated seed label. */
export function hasAbbreviatedCategories(
  categories: CategoryDefault[],
): boolean {
  return categories.some((c) =>
    Object.prototype.hasOwnProperty.call(
      ABBREVIATED_CATEGORY_UPGRADES,
      c.name.trim().toLowerCase(),
    ),
  )
}

/** Ensures the stair-rise worksheet category exists (settings migration). */
export function ensureStairRiseCategory(
  categories: CategoryDefault[],
  hoursPerStair = 0.5,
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
  const stairName = (n: string) => {
    const k = n.toLowerCase()
    return k === 'stair rise' || k === 'stair per rise'
  }
  if (normalized.some((c) => stairName(c.name))) {
    return normalized.map((c) =>
      stairName(c.name)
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
