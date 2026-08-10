import type { FinishKind, MaterialDef } from '../types/settings'
import { LUMBER_SPECIES, lumberMaterialId, stairPartMaterialId } from '../services/lumber'

/**
 * Infer finish chemistry from category + name when `finishKind` is unset.
 * Used for seed data and settings migration.
 */
export function inferFinishKind(
  def: Pick<MaterialDef, 'name' | 'category' | 'finishKind'>,
): FinishKind | undefined {
  if (def.finishKind) return def.finishKind
  const cat = def.category.trim().toLowerCase()
  const n = def.name.toLowerCase()
  if (cat === 'oil') return 'oil'
  if (cat === 'stain') return undefined
  if (cat === 'sealer') {
    if (/\boil\b/.test(n) && !/water/.test(n)) return 'oil_based'
    return 'waterborne'
  }
  if (cat !== 'finish') return undefined
  if (/rubio|monocoat|impacto|miracle oil/.test(n)) return 'oil'
  if (
    /oil[- ]based|oil based poly|poly oil|all court poly oil|duraseal oil-based/.test(
      n,
    )
  ) {
    return 'oil_based'
  }
  if (/\boil\b/.test(n) && /poly|finish/.test(n) && !/water/.test(n)) {
    return 'oil_based'
  }
  return 'waterborne'
}

/** Stamp inferred `finishKind` onto finish / oil / sealer catalog rows. */
export function withInferredFinishKinds(materials: MaterialDef[]): MaterialDef[] {
  return materials.map((m) => {
    const finishKind = inferFinishKind(m)
    if (!finishKind || m.finishKind === finishKind) return m
    return { ...m, finishKind }
  })
}

const ADHESIVE_ID = 'mat_adhesive_wood'

/** Supplier applied to every seeded catalog material. */
export const CATALOG_SUPPLIER = 'Rustic Hardwood Supply'

/**
 * Seed catalog. Coverage is usable square feet per selling unit; edit prices
 * and coverage in Settings. Lumber wider than the adhesive threshold auto-adds
 * the referenced adhesive on an estimate.
 */
export function buildDefaultMaterials(): MaterialDef[] {
  const base: Array<Omit<MaterialDef, 'supplier' | 'autoApply' | 'favorite'>> = [
    // Finishes (coverage per gallon, per coat)
    {
      id: 'mat_wb_poly',
      name: 'Waterborne Poly',
      category: 'finish',
      unit: 'gallon',
      unitPrice: 65,
      coverageSqFt: 450,
      coats: 3,
      widthIn: 0,
      adhesiveId: '',
      finishKind: 'waterborne',
    },
    {
      id: 'mat_ob_poly',
      name: 'Oil-Based Poly',
      category: 'finish',
      unit: 'gallon',
      unitPrice: 45,
      coverageSqFt: 500,
      coats: 3,
      widthIn: 0,
      adhesiveId: '',
      finishKind: 'oil_based',
    },
    {
      id: 'mat_sealer',
      name: 'Sealer',
      category: 'sealer',
      unit: 'gallon',
      unitPrice: 40,
      coverageSqFt: 500,
      coats: 1,
      widthIn: 0,
      adhesiveId: '',
      finishKind: 'waterborne',
    },
    {
      id: 'mat_stain',
      name: 'Stain',
      category: 'stain',
      unit: 'gallon',
      unitPrice: 50,
      coverageSqFt: 400,
      coats: 1,
      widthIn: 0,
      adhesiveId: '',
    },
    // Lumber (coverage per bundle/box)
    {
      id: 'mat_oak_225',
      name: 'Red Oak 2 1/4"',
      category: 'lumber',
      unit: 'bundle',
      unitPrice: 95,
      coverageSqFt: 20,
      coats: 1,
      widthIn: 2.25,
      adhesiveId: '',
    },
    {
      id: 'mat_white_oak_5',
      name: 'White Oak 5"',
      category: 'lumber',
      unit: 'bundle',
      unitPrice: 150,
      coverageSqFt: 20,
      coats: 1,
      widthIn: 5,
      adhesiveId: ADHESIVE_ID,
    },
       // Adhesive
    {
      id: ADHESIVE_ID,
      name: 'Wood Flooring Adhesive',
      category: 'adhesive',
      unit: 'bucket',
      unitPrice: 85,
      coverageSqFt: 60,
      coats: 1,
      widthIn: 0,
      adhesiveId: '',
    },
    // Abrasives
    {
      id: 'mat_abrasives',
      name: 'Abrasives / Sandpaper',
      category: 'abrasive',
      unit: 'set',
      unitPrice: 120,
      coverageSqFt: 1000,
      coats: 1,
      widthIn: 0,
      adhesiveId: '',
    },
  ]
  const catalog = [
    ...base.map((m) => ({
      ...m,
      supplier: '',
      autoApply: false,
      favorite: false,
    })),
    ...buildLobaMaterials(),
    ...buildPallmannMaterials(),
    ...buildSandingMaterials(),
    ...buildRusticMaterials(),
    ...buildStairLumberParts(),
  ]
  // De-dupe by id (first occurrence wins) so a stray id collision can never
  // drop a product or produce duplicate React keys in the catalog table.
  const byId = new Map<string, MaterialDef>()
  for (const m of catalog) {
    if (!byId.has(m.id)) byId.set(m.id, m)
  }
  // Apply Rustic pricing over the LOBA/Pallmann items it duplicates.
  return withInferredFinishKinds(
    [...byId.values()].map((m) => ({
      ...(m.id in RUSTIC_PRICE_OVERRIDES
        ? { ...m, unitPrice: RUSTIC_PRICE_OVERRIDES[m.id] }
        : m),
      supplier: CATALOG_SUPPLIER,
    })),
  )
}

/** Supplier name applied to the Pallmann product line. */
export const PALLMANN_SUPPLIER = 'Pallmann'

/**
 * Pallmann (Uzin Utz) US sealers & finishes from us.pallmann.net/products/
 * finish-guide. `coverageSqFt` is the manufacturer's effective coverage (lower
 * end of the published range, per gallon). `unitPrice` is a typical mid-2026
 * street price per gallon from pro-flooring suppliers - verify/edit locally.
 */
export function buildPallmannMaterials(): MaterialDef[] {
  // [name, category, coverageSqFt, coats, unitPrice]
  const seed: Array<
    [name: string, category: string, coverageSqFt: number, coats: number, unitPrice: number]
  > = [
    // Sealers (one coat)
    ['PALL-X COLOR Sealer', 'sealer', 450, 1, 65],
    ['PALL-X CLEAR Sealer', 'sealer', 450, 1, 61],
    ['PALL-X NATURESEAL Sealer', 'sealer', 550, 1, 78],
    ['PALL-X WHITESEAL Sealer', 'sealer', 550, 1, 80],
    // Finishes (typically two coats)
    ['PALL-X GOLD Finish', 'finish', 450, 2, 138],
    ['PALL-X POWER Finish', 'finish', 450, 2, 108],
    ['PALL-X STEALTH Finish', 'finish', 600, 2, 145],
    ['PALL-X 96 NEXGEN Finish', 'finish', 450, 2, 110],
    ['PALL-X NOW Finish', 'finish', 450, 2, 95],
  ]

  return seed.map(([name, category, coverageSqFt, coats, unitPrice]) => ({
    id: `mat_pallmann_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
    name,
    category,
    unit: 'gallon',
    unitPrice,
    coverageSqFt,
    coats,
    widthIn: 0,
    adhesiveId: '',
    supplier: CATALOG_SUPPLIER,
    autoApply: false,
    favorite: false,
  }))
}

/** Supplier name applied to Festool abrasive lines. */
export const FESTOOL_SUPPLIER = 'Festool'

/**
 * Product-line suppliers introduced by the Rustic Wood Floor Supply catalog
 * (rusticwoodfloorsupply.com). LOBA/Pallmann reuse the existing supplier names.
 */
export const RUSTIC_SUPPLIERS = [
  'Bona',
  'Arboritec',
  'DuraSeal',
  'Glitsa',
  '3M',
  'Norton',
  'American Sanders',
  'Rubio Monocoat',
  'Minwax',
  'Primatech',
  CATALOG_SUPPLIER,
]

/** Material categories introduced by the Rustic Wood Floor Supply catalog. */
export const RUSTIC_CATEGORIES = [
  'equipment',
  'cleaning',
  'fastener',
  'moisture barrier',
  'vent',
]

/**
 * Rustic Wood Floor Supply products (names + street prices from
 * rusticwoodfloorsupply.com, mid-2026). Excludes prefinished, engineered, and
 * vinyl flooring per request. Items shown as "Select options" on the site have
 * no single price and are seeded at 0 for the user to fill in. Coverage is a
 * typical default for liquid coats (edit as needed); 0 = manual quantity.
 */
export function buildRusticMaterials(): MaterialDef[] {
  // [name, category, unit, unitPrice, supplier, coverageSqFt?, coats?, widthIn?]
  // Prices for items Rustic lists as "Call For Pricing" are typical mid-2026
  // street prices (verify/edit locally). Coverage is usable sq ft per selling
  // unit; for abrasives it is floor sq ft sanded per disc/belt/box, for
  // fasteners sq ft installed per box, and for by-the-foot lumber it is 1.
  const seed: Array<
    [
      name: string,
      category: string,
      unit: string,
      unitPrice: number,
      supplier: string,
      coverageSqFt?: number,
      coats?: number,
      widthIn?: number,
    ]
  > = [
    // --- Finishes ---
    ['Arboritec Genuine 5', 'finish', 'gallon', 191.76, 'Arboritec'],
    ['Arboritec Avenue Finish', 'finish', 'gallon', 170.6, 'Arboritec'],
    ['Arboritec Classic+ Finish', 'finish', 'gallon', 112.41, 'Arboritec'],
    ['Arboritec Genuine Naked Finish', 'finish', 'gallon', 204.99, 'Arboritec'],
    ['DuraSeal DuraClear Finish', 'finish', 'gallon', 102.35, 'DuraSeal'],
    ['DuraSeal DuraClear Max Finish', 'finish', 'gallon', 189.75, 'DuraSeal'],
    ['DuraSeal Oil-Based Poly', 'finish', 'gallon', 50, 'DuraSeal', 500, 3],
    ['DuraSeal Waterbased Polyurethane', 'finish', 'gallon', 80.5, 'DuraSeal'],
    ['Glitsa Gold Seal Finish', 'finish', 'gallon', 95, 'Glitsa', 375, 2],
    ['Pallmann Pall-X Pure Finish', 'finish', 'gallon', 167.8, 'Pallmann'],
    // --- Sealers ---
    ['Arboritec First Coat Sealer', 'sealer', 'gallon', 99.19, 'Arboritec'],
    ['Arboritec Vibrant Sealer', 'sealer', 'gallon', 204.99, 'Arboritec'],
    ['DuraSeal Quick Dry Sealer - Oil-Based', 'sealer', 'gallon', 50, 'DuraSeal', 500, 1],
    ['DuraSeal Fast Dry Sanding Sealer', 'sealer', 'gallon', 75, 'DuraSeal'],
    ['Glitsa Bacca Sealer', 'sealer', 'gallon', 90, 'Glitsa', 325, 1],
    ['Glitsa Sealer (Green Label)', 'sealer', 'gallon', 95, 'Glitsa', 350, 1],
    // --- Stains ---
    ['DuraSeal Quick Coat Stain', 'stain', 'gallon', 85, 'DuraSeal'],
    ['Minwax Stain - Wood Finish', 'stain', 'gallon', 55, 'Minwax'],
    // --- Oils / penetrating ---
    ['Arboritec Miracle Oil', 'oil', 'gallon', 129, 'Arboritec', 500, 1],
    ['Rubio Monocoat Oil Plus 2C', 'oil', 'unit', 189, 'Rubio Monocoat', 350, 1],
    ['Rubio Monocoat Fumed', 'oil', 'unit', 120, 'Rubio Monocoat', 500, 1],
    ['Rubio Monocoat Pre-Aging', 'oil', 'unit', 110, 'Rubio Monocoat', 500, 1],
    ['Rubio Monocoat Smoke', 'oil', 'unit', 130, 'Rubio Monocoat', 400, 1],
    // --- Gym floor finishes ---
    ['Bona All Court Poly Oil Finish', 'finish', 'gallon', 157.87, 'Bona'],
    ['Bona CourtLines Paint (4 Quarts)', 'finish', 'case', 139.15, 'Bona'],
    ['Bona DriFast Sport Seal Oil Sealer', 'sealer', 'gallon', 196.73, 'Bona'],
    ['Bona SuperSport Finish', 'finish', 'gallon', 414.12, 'Bona'],
    ['Bona SuperSport HD Finish', 'finish', 'gallon', 431.11, 'Bona'],
    ['Bona SuperSport One Finish', 'finish', 'gallon', 376.46, 'Bona'],
    ['Bona SuperSport Seal Sealer', 'sealer', 'gallon', 292.68, 'Bona'],
    // --- Adhesives / glue ---
    ['Bona R851 Trowel Glue', 'adhesive', 'unit', 172.44, 'Bona', 200],
    ['Pallmann P7 Adhesive', 'adhesive', 'unit', 175, 'Pallmann', 60],
    ['Pallmann P5 Adhesive', 'adhesive', 'unit', 165, 'Pallmann', 60],
    ['Wakol MS 260 Glue', 'adhesive', 'unit', 174.23, 'LOBA', 60],
    ['Wakol MS 262 Sausage Glue', 'adhesive', 'each', 14.95, 'LOBA', 20],
    // --- Fillers ---
    ['DuraSeal Trowelable Wood Filler', 'filler', 'gallon', 45, 'DuraSeal', 250],
    ['Pallmann Pall-X Filler', 'filler', 'gallon', 78.23, 'Pallmann', 250],
    // --- Moisture barrier ---
    ['Wakol PU280 Moisture Barrier', 'moisture barrier', 'pail', 305.84, 'LOBA', 200],
    // --- Cleaning supplies (coverage n/a) ---
    ["Arboritec Clean n' Coat", 'cleaning', 'unit', 180, 'Arboritec'],
    ['Arboritec Cleaner', 'cleaning', 'unit', 80, 'Arboritec'],
    ['Bona Pro Series Hardwood Floor Cleaner (Gallon Refill)', 'cleaning', 'gallon', 48.58, 'Bona'],
    ['Bona Pro Series Hardwood Floor Mop', 'cleaning', 'each', 45.29, 'Bona'],
    ['Glitsa Cleaner', 'cleaning', 'unit', 32, 'Glitsa'],
    ['Glitsa Professional Tack Mop w/ Wet & Dry Microfiber Pad', 'cleaning', 'each', 72.86, 'Glitsa'],
    ['Rubio Monocoat Surface Care Spray Kit', 'cleaning', 'kit', 22.99, 'Rubio Monocoat'],
    ['Rubio Monocoat Universal Maintenance Oil', 'cleaning', 'unit', 45, 'Rubio Monocoat'],
    ['Rubio Monocoat Raw Wood Cleaner', 'cleaning', 'unit', 40, 'Rubio Monocoat'],
    ['Rubio Monocoat Tannin Remover', 'cleaning', 'unit', 40, 'Rubio Monocoat'],
    ['Rubio Monocoat Soap', 'cleaning', 'unit', 25, 'Rubio Monocoat'],
    // --- Equipment (coverage n/a) ---
    ['American Sanders 1600DC Buffer/Rotary Sander', 'equipment', 'each', 2671.68, 'American Sanders'],
    ['American Sanders FloorCrafter 8" Belt Sander', 'equipment', 'each', 8117.85, 'American Sanders'],
    ['American Sanders RS-16DC Rotary Sander w/ Dust Control', 'equipment', 'each', 1799.75, 'American Sanders'],
    ['American Sanders Super 7R Edger', 'equipment', 'each', 2700.2, 'American Sanders'],
    ['Pallmann Cobra 8" Edger', 'equipment', 'each', 8500, 'Pallmann'],
    // --- Sandpaper / abrasives (coverage = floor sq ft per unit) ---
    ['3M 16" Red Scrubbing Buffer Pad', 'abrasive', 'each', 6.38, '3M', 1500],
    ['3M 16" SPP Buffer Pad', 'abrasive', 'each', 15.34, '3M', 1500],
    ['3M 16" Thin Driver Buffer Pad', 'abrasive', 'each', 11.21, '3M', 1000],
    ['3M 16" White Polishing Buffer Pad', 'abrasive', 'each', 8.38, '3M', 2000],
    ['3M 16" Buffer Screens', 'abrasive', 'each', 6, '3M', 200],
    ['3M 16" Easy Change Buffer Discs', 'abrasive', 'each', 6, '3M', 250],
    ['3M 5" Gold Hookit II Discs', 'abrasive', 'box', 18.4, '3M', 2000],
    ['3M Regalite 5" 8 Hole H&L Disc', 'abrasive', 'each', 0.75, '3M', 40],
    ['3M Regalite 5" Clean Sanding Disc', 'abrasive', 'box', 44.28, '3M', 2000],
    ['3M Regalite 6" 6 Hole H&L Discs', 'abrasive', 'each', 1.15, '3M', 50],
    ['3M Regalite 7" Edger Discs Quick Change', 'abrasive', 'each', 1.5, '3M', 60],
    ['3M Regalite 7" x 5/16" Edger Discs', 'abrasive', 'each', 1.5, '3M', 60],
    ['3M Regalite 8" Sanding Belts (7-7/8" x 29-1/2")', 'abrasive', 'each', 12, '3M', 400],
    ['3M Regalite 10" Sanding Belts (9-7/8" x 29-1/2")', 'abrasive', 'each', 12, '3M', 400],
    ['3M Regalite 12" Sanding Belts (11-7/8" x 31-1/2")', 'abrasive', 'each', 16, '3M', 400],
    ['Norton Red Heat 8" Sanding Belts (7-7/8" x 29-1/2")', 'abrasive', 'each', 12, 'Norton', 400],
    ['Norton Red Heat 10" Sanding Belts (9-7/8" x 29-1/2")', 'abrasive', 'each', 13, 'Norton', 400],
    ['Norton 5" Mesh Power Discs', 'abrasive', 'box', 65, 'Norton', 2500],
    ['Norton 5" Blaze Discs', 'abrasive', 'box', 55, 'Norton', 2000],
    ['Norton 5" Blaze Multiair Cyclonic Disc', 'abrasive', 'box', 60, 'Norton', 2000],
    ['Norton 6" Mesh Power Discs', 'abrasive', 'box', 75, 'Norton', 2500],
    ['Norton 6" Blaze Discs', 'abrasive', 'box', 65, 'Norton', 2000],
    ['Norton 6" Blaze Multiair Cyclonic Disc', 'abrasive', 'box', 70, 'Norton', 2000],
    ['Norton 7" Blaze H&L Disc', 'abrasive', 'each', 1.61, 'Norton', 60],
    ['Norton 7" Mesh Power Discs', 'abrasive', 'box', 85, 'Norton', 2500],
    ['Norton 8" Mesh Power Discs', 'abrasive', 'box', 95, 'Norton', 3000],
    ['Norton Red Heat 5" Disc H&L', 'abrasive', 'box', 45, 'Norton', 2000],
    ['Norton Red Heat 6" Discs H&L', 'abrasive', 'box', 55, 'Norton', 2000],
    ['Norton Red Heat 7" x 5/16" Edger Discs', 'abrasive', 'box', 60, 'Norton', 2500],
    ['Norton PSA Sanding Rolls', 'abrasive', 'roll', 78.02, 'Norton', 500],
    ['Norton Blaze 12" Cloth Gym Rolls', 'abrasive', 'roll', 180, 'Norton', 750],
    ['Norton Red Heat 12" Cloth Gym Rolls', 'abrasive', 'roll', 170, 'Norton', 750],
    // --- Fasteners (coverage = sq ft installed per box) ---
    ['1-1/2" 16g Cleats', 'fastener', 'box', 45, 'Primatech', 300],
    ['1-3/4" 16g Cleats', 'fastener', 'box', 48, 'Primatech', 300],
    ['2" 16g Cleats', 'fastener', 'box', 52, 'Primatech', 300],
    ['1-1/2" 18g Cleats', 'fastener', 'box', 42, 'Primatech', 300],
    ['1-3/4" 18g Cleats', 'fastener', 'box', 45, 'Primatech', 300],
    ['1-3/4" Edge Nails (16g)', 'fastener', 'box', 48, 'Primatech', 300],
    ['2" x 1/2" Staples', 'fastener', 'box', 40, 'Primatech', 300],
    ['1-1/2" x 1/2" Staples', 'fastener', 'box', 38, 'Primatech', 300],
    ['1-1/2" x 1/4" Staples', 'fastener', 'box', 38, 'Primatech', 300],
    ['2" Finish Nails', 'fastener', 'box', 12, 'Primatech', 300],
    // --- Flush-mount vents (priced per each; coverage n/a) ---
    ['Hickory Flush Mount Vent', 'vent', 'each', 55, 'Rustic Wood Floor Supply'],
    ['Maple Flush Mount Vent', 'vent', 'each', 50, 'Rustic Wood Floor Supply'],
    ['Red Birch Flush Mount Vent', 'vent', 'each', 58, 'Rustic Wood Floor Supply'],
    ['Red Oak Flush Mount Vent', 'vent', 'each', 45, 'Rustic Wood Floor Supply'],
    ['Walnut Flush Mount Vent', 'vent', 'each', 75, 'Rustic Wood Floor Supply'],
    ['White Oak Flush Mount Vent', 'vent', 'each', 55, 'Rustic Wood Floor Supply'],
    ['Yellow Birch Flush Mount Vent', 'vent', 'each', 52, 'Rustic Wood Floor Supply'],
  ]

  const coverageFor = (category: string): { coverageSqFt: number; coats: number } => {
    if (category === 'finish') return { coverageSqFt: 500, coats: 2 }
    if (category === 'sealer') return { coverageSqFt: 500, coats: 1 }
    if (category === 'stain') return { coverageSqFt: 500, coats: 1 }
    return { coverageSqFt: 0, coats: 1 }
  }

  const mapped: MaterialDef[] = seed.map(
    ([name, category, unit, unitPrice, , coverageSqFt, coats, widthIn]) => {
      const def = coverageFor(category)
      return {
        id: `mat_rustic_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
        name,
        category,
        unit,
        unitPrice,
        coverageSqFt: coverageSqFt ?? def.coverageSqFt,
        coats: coats ?? def.coats,
        widthIn: widthIn ?? 0,
        adhesiveId: '',
        supplier: CATALOG_SUPPLIER,
        autoApply: false,
    favorite: false,
      }
    },
  )

  return [...mapped, ...buildRusticLumber()]
}

// Width options offered per species on rusticwoodfloorsupply.com (in inches).
const OAK_WIDTHS = [2.25, 3, 3.25, 4, 5, 6, 7, 8, 9, 10]
const MID_WIDTHS = [2.25, 3, 3.25, 4, 5, 6]
const MAPLE_WIDTHS = [2.25, 3, 3.25, 4, 5]

/**
 * Solid unfinished hardwood flooring, expanded into one catalog row per
 * available width so each width is selectable (and drives the >4" auto-glue).
 * Priced per sq ft (typical mid-2026; verify locally); coverage is 1 (per sq ft).
 * Species and grade are stored as structured fields; name is species only.
 * Material ids stay stable via lumberMaterialId (legacy slug).
 */
export function buildRusticLumber(): MaterialDef[] {
  // [species, grade, price per sq ft, available widths]
  const species: Array<
    [species: string, grade: string, pricePerSqFt: number, widths: number[]]
  > = [
    ['American Cherry', 'Select', 7.5, MID_WIDTHS],
    ['American Cherry', '#1 Common', 6.5, MID_WIDTHS],
    ['American Cherry', '#2 Common', 5, MID_WIDTHS],
    ['Ash', '', 4.75, OAK_WIDTHS],
    ['Hickory', 'Select', 5.5, MID_WIDTHS],
    ['Hickory', '#1 Common', 4.5, MID_WIDTHS],
    ['Hickory', 'Character / #2 Common', 3.75, MID_WIDTHS],
    ['Maple', '1st Grade', 5.25, MAPLE_WIDTHS],
    ['Maple', '2nd Grade', 4.25, MAPLE_WIDTHS],
    ['Maple', '3rd Grade', 3.25, MAPLE_WIDTHS],
    ['Red Oak', 'Select', 4.75, OAK_WIDTHS],
    ['Red Oak', '#1 Common', 3.75, OAK_WIDTHS],
    ['Red Oak', '#2 Common', 2.95, OAK_WIDTHS],
    ['White Oak', 'Select', 5.75, OAK_WIDTHS],
    ['White Oak', '#1 Common', 4.75, OAK_WIDTHS],
    ['White Oak', '#2 Common', 3.75, OAK_WIDTHS],
    ['Yellow Birch', 'Select', 4.95, MID_WIDTHS],
    ['Yellow Birch', '#1 Common', 4.25, MID_WIDTHS],
    ['Yellow Birch', '#2 Common', 3.25, MID_WIDTHS],
  ]

  return species.flatMap(([sp, grade, pricePerSqFt, widths]) =>
    widths.map((w) => ({
      id: lumberMaterialId(sp, grade, w),
      name: sp,
      category: 'lumber',
      unit: 'sqft',
      unitPrice: pricePerSqFt,
      coverageSqFt: 1,
      coats: 1,
      widthIn: w,
      species: sp,
      grade,
      adhesiveId: '',
      supplier: CATALOG_SUPPLIER,
      autoApply: false,
    favorite: false,
    })),
  )
}

const STAIR_PARTS: Array<'tread' | 'riser' | 'bullnose'> = [
  'tread',
  'riser',
  'bullnose',
]

/**
 * Stair millwork catalog: one tread, riser, and bullnose row per wood species.
 * Priced per piece (each); quantities auto-calculate from staircase areas.
 */
export function buildStairLumberParts(): MaterialDef[] {
  return LUMBER_SPECIES.flatMap((species) =>
    STAIR_PARTS.map((part) => ({
      id: stairPartMaterialId(species, part),
      name: `${species} ${part.charAt(0).toUpperCase()}${part.slice(1)}`,
      category: 'lumber',
      unit: 'each',
      unitPrice: 0,
      coverageSqFt: 0,
      coats: 1,
      widthIn: 0,
      species,
      grade: '',
      lumberPart: part,
      adhesiveId: '',
      supplier: CATALOG_SUPPLIER,
      autoApply: false,
    favorite: false,
    })),
  )
}

/**
 * Rustic pricing for products that duplicate LOBA/Pallmann items already seeded
 * into the catalog. Keyed by the existing material id so the migration can
 * override those prices in place instead of creating duplicate rows.
 */
export const RUSTIC_PRICE_OVERRIDES: Record<string, number> = {
  mat_pallmann_pall_x_color_sealer: 75.67,
  mat_pallmann_pall_x_gold_finish: 146.2,
  mat_pallmann_pall_x_whiteseal_sealer: 87.71,
  mat_pallmann_pall_x_power_finish: 118.22,
  mat_loba_loba_2k_duo: 201.25,
  mat_loba_loba_easyprime_sealer: 93.15,
  mat_loba_loba_easyfill: 74.75,
}

/**
 * Sanding & finishing shop consumables (abrasives, screens, pads, rags).
 * Most are priced at 0 for the user to fill in; the Festool 5" disc lines carry
 * typical mid-2026 US per-box pricing. Coverage is 0 (manual quantity).
 */
export function buildSandingMaterials(): MaterialDef[] {
  // [name, category, unit, unitPrice?, supplier?, coverageSqFt?]
  // Palm-sander and multi-disc lines are Festool Granat 5" (125 mm) discs.
  // Festool sells coarse grits (<=80) in boxes of 50 (~$45) and finer grits
  // (>=100) in boxes of 100 (~$74); Granat has no true P50 (closest is P40/P60).
  // Prices are typical mid-2026 US shop pricing; coverage is floor sq ft sanded
  // per selling unit (per roll/disc/screen/pad, or per box for Festool discs).
  const seed: Array<
    [
      name: string,
      category: string,
      unit: string,
      unitPrice?: number,
      supplier?: string,
      coverageSqFt?: number,
    ]
  > = [
    // Drum / big machine sander grits
    ['Drum Sander Paper - 16 Grit', 'abrasive', 'roll', 7, '', 200],
    ['Drum Sander Paper - 32 Grit', 'abrasive', 'roll', 7, '', 250],
    ['Drum Sander Paper - 50 Grit', 'abrasive', 'roll', 8, '', 300],
    ['Drum Sander Paper - 80 Grit', 'abrasive', 'roll', 8, '', 350],
    ['Drum Sander Paper - 100 Grit', 'abrasive', 'roll', 9, '', 400],
    // Edger disks
    ['Edger Disk - 16 Grit', 'abrasive', 'disc', 1.2, '', 30],
    ['Edger Disk - 36 Grit', 'abrasive', 'disc', 1.3, '', 40],
    ['Edger Disk - 50 Grit', 'abrasive', 'disc', 1.4, '', 50],
    ['Edger Disk - 80 Grit', 'abrasive', 'disc', 1.5, '', 60],
    ['Edger Disk - 100 Grit', 'abrasive', 'disc', 1.5, '', 70],
    ['Edger Disk - 120 Grit', 'abrasive', 'disc', 1.5, '', 80],
    // Multi-disc grits (Festool Granat 5" discs)
    ['Multi-Disc Sander - Festool Granat 5" 50 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 1500],
    ['Multi-Disc Sander - Festool Granat 5" 60 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 1800],
    ['Multi-Disc Sander - Festool Granat 5" 80 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 2000],
    ['Multi-Disc Sander - Festool Granat 5" 100 Grit (box of 100)', 'abrasive', 'box', 74, FESTOOL_SUPPLIER, 5000],
    ['Multi-Disc Sander - Festool Granat 5" 120 Grit (box of 100)', 'abrasive', 'box', 74, FESTOOL_SUPPLIER, 6000],
    // Palm sander grits (Festool Granat 5" discs)
    ['Palm Sander - Festool Granat 5" 50 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 1500],
    ['Palm Sander - Festool Granat 5" 60 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 1800],
    ['Palm Sander - Festool Granat 5" 80 Grit (box of 50)', 'abrasive', 'box', 45, FESTOOL_SUPPLIER, 2000],
    ['Palm Sander - Festool Granat 5" 100 Grit (box of 100)', 'abrasive', 'box', 74, FESTOOL_SUPPLIER, 5000],
    ['Palm Sander - Festool Granat 5" 120 Grit (box of 100)', 'abrasive', 'box', 74, FESTOOL_SUPPLIER, 6000],
    // Buffer screens
    ['Buffer Screen - 120 Grit', 'abrasive', 'each', 6, '', 200],
    ['Buffer Screen - 180 Grit', 'abrasive', 'each', 6, '', 250],
    ['Buffer Screen - 220 Grit', 'abrasive', 'each', 6, '', 300],
    // Buffer pads
    ['Buffer Pad - Thin', 'abrasive', 'each', 10, '', 1000],
    ['Buffer Pad - Thick', 'abrasive', 'each', 11, '', 1000],
    ['Buffer Pad - Maroon', 'abrasive', 'each', 8, '', 1500],
    ['Buffer Pad - Buffing', 'abrasive', 'each', 8, '', 2000],
    // Misc consumables
    ['Rags', 'other', 'box', 15, '', 0],
  ]

  return seed.map(
    ([name, category, unit, unitPrice = 0, , coverageSqFt = 0]) => ({
      id: `mat_shop_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
      name,
      category,
      unit,
      unitPrice,
      coverageSqFt,
      coats: 1,
      widthIn: 0,
      adhesiveId: '',
      supplier: CATALOG_SUPPLIER,
      autoApply: false,
    favorite: false,
    }),
  )
}

/** Material categories introduced by the LOBA product line. */
export const LOBA_CATEGORIES = ['sealer', 'stain', 'oil', 'filler', 'additive']

/** Supplier name applied to the LOBA product line. */
export const LOBA_SUPPLIER = 'LOBA'

/**
 * LOBA (Loba-Wakol US) hardwood floor product line sourced from
 * https://www.loba.de/us_en/products. Coverage is from LOBA's technical data;
 * `unitPrice` is a typical mid-2026 street price per selling unit from
 * pro-flooring suppliers - verify/edit locally. Items sold in smaller cans
 * (stains, oils, additives) are priced per their retail can, not per gallon.
 */
export function buildLobaMaterials(): MaterialDef[] {
  // [name, category, unit, coverageSqFt, coats, unitPrice]
  const seed: Array<
    [
      name: string,
      category: string,
      unit: string,
      coverageSqFt: number,
      coats: number,
      unitPrice: number,
    ]
  > = [
    // 1K finishes (500-600 sq ft/gal per coat)
    ['LOBA EasyFinish (1K)', 'finish', 'gallon', 500, 3, 85],
    ['LOBA Hybrid (1K)', 'finish', 'gallon', 500, 3, 85],
    ['LOBA Viva (1K)', 'finish', 'gallon', 500, 3, 85],
    ['LOBA Life (1K)', 'finish', 'gallon', 500, 3, 95],
    // 2K finishes
    ['LOBA 2K Duo', 'finish', 'gallon', 500, 3, 145],
    ['LOBA 2K InvisibleProtect', 'finish', 'gallon', 400, 2, 145],
    ['LOBA 2K Supra A.T.', 'finish', 'gallon', 500, 3, 171],
    // On-site UV finish (sold in 2.5 gal; price is per-gallon equivalent)
    ['LOBA Rush (UV)', 'finish', 'gallon', 400, 2, 210],
    // Sealers
    ['LOBA EasyPrime Sealer', 'sealer', 'gallon', 400, 1, 76],
    ['LOBA AmberPrime Sealer', 'sealer', 'gallon', 400, 1, 76],
    ['LOBA 2K Intensive Sealer', 'sealer', 'gallon', 500, 1, 95],
    // Stains / colorants (ProColor, sold in 750 ml cans)
    ['LOBA Stain', 'stain', 'can', 500, 1, 70],
    ['LOBA PreTone', 'stain', 'can', 500, 1, 70],
    // High-solid oils (ImpactOil transparent 2.5 kg; Color 0.75 kg)
    ['LOBA 2K ImpactOil', 'oil', 'unit', 450, 1, 150],
    ['LOBA 2K ImpactOil Color', 'oil', 'can', 200, 2, 100],
    // Filler
    ['LOBA EasyFill', 'filler', 'gallon', 250, 1, 71],
    // Additives
    ['LOBA Whitener', 'additive', 'bottle', 0, 1, 35],
    ['LOBA Amberizer', 'additive', 'bottle', 0, 1, 35],
    ['LOBA UV-Protect', 'additive', 'bottle', 0, 1, 35],
    ['LOBA Argo (Retarder)', 'additive', 'bottle', 0, 1, 30],
    ['LOBA SlipResist', 'additive', 'bottle', 0, 1, 40],
    // Special products
    ['LOBA 2K Contact (Adhesion Promoter)', 'other', 'quart', 500, 1, 60],
    // LOBASAND abrasives & pads (coverage = floor sq ft per disc/pad)
    ['LOBASAND Ceramic Abrasives', 'abrasive', 'each', 50, 1, 9],
    ['LOBASAND Zirconium Abrasives', 'abrasive', 'each', 50, 1, 7],
    ['LOBASAND Pads', 'abrasive', 'each', 1500, 1, 12],
  ]

  return seed.map(([name, category, unit, coverageSqFt, coats, unitPrice]) => ({
    id: `mat_loba_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
    name,
    category,
    unit,
    unitPrice,
    coverageSqFt,
    coats,
    widthIn: 0,
    adhesiveId: '',
    supplier: CATALOG_SUPPLIER,
    autoApply: false,
    favorite: false,
  }))
}
