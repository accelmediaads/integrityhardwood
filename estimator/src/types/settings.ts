export interface CategoryDefault {
  id: string
  /** Display name, e.g. "Big Machine Rough Sand". */
  name: string
  /** Flat hours used on every job when autoHours is off (e.g. office, drive). */
  defaultHours: number
  /** Labor hours per 1,000 sq ft when autoHours is on (e.g. install, sanding). */
  hoursPer1000SqFt: number
  /**
   * When true, worksheet hours = hoursPer1000SqFt × job sq ft / 1000.
   * When false, worksheet hours = defaultHours (same on every job).
   */
  autoHours: boolean
  /** Labor hours per stair rise (used when autoStairHours is on). */
  hoursPerStair: number
  /** When true, worksheet hours = hoursPerStair × total stair rises. */
  autoStairHours: boolean
  /**
   * Default hourly rate for this category. When null, the global default
   * hourly rate is used.
   */
  hourlyRate: number | null
  /** Default flat materials cost for this category (used when auto is off). */
  defaultMaterials: number
  /** Default materials cost per square foot (used when auto is on). */
  materialsPerSqFt: number
  /** When true, new lines auto-calculate materials from square footage. */
  autoMaterials: boolean
  /** Optional detail text seeded onto worksheet lines for this category. */
  description: string
}

import type { MaterialCategory } from './estimate'

/** Default bid line seeded into new estimates (configured in Settings). */
export interface BidLineTemplate {
  id: string
  /** Short label shown as the line heading on the bid. */
  title: string
  /** Longer scope text under the title (optional). */
  description: string
}

/**
 * Finish chemistry family. Selecting a finish of a given kind swaps companion
 * materials and worksheet coat lines via `Settings.finishSystemBundles`.
 */
export type FinishKind = 'waterborne' | 'oil_based' | 'oil'

/**
 * Companions + worksheet categories for one finish chemistry family.
 * Controlled category names are the union across all bundles; accepting a
 * finish keeps only that kind's names and omits the rest.
 */
export interface FinishSystemBundle {
  kind: FinishKind
  /** Companion catalog ids (sealers, etc.) — not the chosen topcoat. */
  materialIds: string[]
  /** Worksheet category names kept/added for this system (matched by name). */
  categoryNames: string[]
}

/** A material in the catalog. Costs/coverage are per selling unit. */
export interface MaterialDef {
  id: string
  name: string
  category: MaterialCategory
  /** Selling unit, e.g. gallon, bundle, bucket, box. */
  unit: string
  unitPrice: number
  /** Usable square feet per unit (0 = flat/manual quantity). */
  coverageSqFt: number
  /** Default coats for finishes. */
  coats: number
  /** Lumber board width in inches (0 for non-lumber). */
  widthIn: number
  /** For lumber: wood species, e.g. "Red Oak" (optional; organizes the catalog). */
  species?: string
  /** For lumber: grade, e.g. "Select", "#1 Common" (optional). */
  grade?: string
  /**
   * For lumber: flooring boards vs stair millwork. Flooring rows drive plank
   * sizing; tread / riser / bullnose rows are counted from staircase areas.
   */
  lumberPart?: 'flooring' | 'tread' | 'riser' | 'bullnose'
  /**
   * Finish chemistry family for finish / oil / sealer products. Drives
   * companion materials and worksheet coat lines when the finish is accepted.
   */
  finishKind?: FinishKind
  /** For lumber: id of the adhesive to auto-add when width exceeds threshold. */
  adhesiveId: string
  /** Supplier this material is sourced from (name; '' = unassigned). */
  supplier: string
  /** When true, this material is auto-added to every new estimate. */
  autoApply: boolean
  /** When true, shown in the Favorites picker on estimates. */
  favorite: boolean
}

/** Worksheet categories and catalog materials auto-loaded for a job type. */
export interface JobTypeProfile {
  /** Matches a name in settings.jobTypes. */
  jobType: string
  /** Category ids from settings.categories to seed worksheet lines. */
  categoryIds: string[]
  /** Material def ids from settings.materialCatalog. */
  materialIds: string[]
}

export interface CompanyProfile {
  name: string
  address: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
  license: string
  /** Data URL for a logo image (optional). */
  logo: string
}

export interface Settings {
  company: CompanyProfile
  /** Fallback hourly rate used when a category has no explicit rate. */
  defaultHourlyRate: number
  /** Percentage (e.g. 8.25 for 8.25%). */
  taxRate: number
  /** @deprecated Unused — markup removed from pricing. */
  markupRate: number
  /** Minimum total charge; grand total is raised to this if below. */
  minimumCharge: number
  /** @deprecated Unused — trip fee removed from pricing. */
  tripFee: number
  /** Labor hours generated per 100 square feet of floor area (rooms/closets). */
  hoursPer100SqFt: number
  /** Labor hours per stair rise (also seeds the stair rise worksheet category). */
  hoursPerStair: number
  /** Labor hours generated per staircase landing. */
  hoursPerLanding: number
  /** Selectable job types (e.g. Install, Refinish, Clear Recoat, Patch). */
  jobTypes: string[]
  /** Per job type: which worksheet categories and materials to auto-load. */
  jobTypeProfiles: JobTypeProfile[]
  /** Default labor hours added per weave (lace-in) on mixed jobs. */
  hoursPerWeave: number
  /** Material suppliers / vendors. */
  suppliers: string[]
  /** Editable list of material categories used in the catalog. */
  materialCategories: string[]
  /** Catalog of selectable materials. */
  materialCatalog: MaterialDef[]
  /**
   * Per finish chemistry: companion materials and worksheet coat lines applied
   * when a finish of that kind is accepted under Floor Options.
   */
  finishSystemBundles: FinishSystemBundle[]
  /** Default waste / overage percentage for coverage-based quantities. */
  wasteFactor: number
  /** Lumber wider than this (inches) auto-adds an adhesive. */
  adhesiveWidthThresholdIn: number
  /** Ordered list of default categories seeded into new estimates. */
  categories: CategoryDefault[]
  /** Terms / disclaimer text printed on the bid. */
  bidTerms: string
  /** Default customer-facing bid lines seeded into new estimates. */
  bidLines: BidLineTemplate[]
  /**
   * Default wording for new bid acceptance forms (warranties, liability, etc.).
   * Editable in Settings → Acceptance.
   */
  acceptanceDefaults: AcceptanceDefaults
}

/** Company defaults for the hardwood flooring acceptance agreement. */
export interface AcceptanceDefaults {
  scopeIncludes: string
  progressPayments: string
  paymentDueDays: number
  lateFeePercent: number
  /** Default deposit as a fraction of contract total (e.g. 0.5 = 50%). */
  depositPercent: number
  warranty: string
  changes: string
  liability: string
  insurance: string
  subcontractors: string
  termination: string
  cleanup: string
}
