export interface Customer {
  name: string
  address: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
}

export interface EstimateDates {
  /** ISO date string (yyyy-mm-dd) the estimate was created / quoted. */
  estimateDate: string
  /** Proposed job start date. */
  startDate: string
  /** Estimated completion date. */
  completionDate: string
}

export interface JobInfo {
  jobType: string
  squareFeet: number
  floorType: string
  /** Customer-facing scope / project description on the bid. */
  description: string
  notes: string
}

/**
 * One customer-facing row on the bid. Seeded from Settings templates;
 * title and description can be overridden per estimate.
 */
export interface BidPresentationLine {
  id: string
  /** Settings template this line was created from. */
  templateId?: string
  /** Short label shown as the line heading on the bid. */
  title: string
  /** Longer scope text under the title (optional). */
  description: string
  /** When true, omitted from the printed/PDF bid. */
  hidden?: boolean
}

/** Editable layout for the customer bid. */
export interface BidCustomization {
  /** Per-estimate terms; empty string uses the company default from Settings. */
  terms: string
  /** Customer-facing bid lines (seeded from Settings on new estimates). */
  lines?: BidPresentationLine[]
}

/**
 * Named bucket for organizing job aspects on the estimate and bid
 * (e.g. "Main floor", "Stairs").
 */
export interface JobAspectGroup {
  id: string
  label: string
  /** Display order (lower first). */
  sortOrder: number
}

/**
 * A priced package of work on the estimate (e.g. Demolition vs Install & finish).
 * Optional aspects can be omitted by the customer to reduce the bid total.
 * Install vs Refinish vs Combined bid options come from each room's job type.
 */
export interface JobAspect {
  id: string
  /** Short label on the bid, e.g. "Demolition". */
  label: string
  /**
   * Short summary under the label (optional). Prefer `includes` for a scoped
   * checklist; kept for backward compatibility and as a one-line fallback.
   */
  description: string
  /** Bullet items describing what this aspect covers (shown on the bid). */
  includes: string[]
  /** Customer may omit this aspect to save money. */
  optional: boolean
  /**
   * Whether this aspect is in the working package (estimator default / customer
   * choice). Required aspects are always treated as included.
   */
  included: boolean
  /** Display order on the bid (lower first). */
  sortOrder: number
  /**
   * Parent group id when aspects are organized into named groups.
   * Empty / missing = ungrouped.
   */
  groupId?: string
}

/**
 * A single worksheet row. Row cost = (hours * hourlyRate) + materials.
 */
export interface LineItem {
  id: string
  category: string
  /** Optional detail shown on the worksheet (internal planning). */
  description: string
  /** Customer-facing description on the bid / PDF for this line. */
  bidDescription: string
  hours: number
  /** Labor hours per 1,000 sq ft (used when autoHours is true). */
  hoursPer1000SqFt: number
  /** When true, hours = hoursPer1000SqFt * job square feet / 1000. */
  autoHours: boolean
  /** Labor hours per stair rise (used when autoStairHours is true). */
  hoursPerStair: number
  /** When true, hours = hoursPerStair × total stair rises on the job. */
  autoStairHours: boolean
  hourlyRate: number
  /** Flat materials cost (used when autoMaterials is false). */
  materials: number
  /** Materials cost per square foot (used when autoMaterials is true). */
  materialsPerSqFt: number
  /** When true, materials = materialsPerSqFt * job square feet. */
  autoMaterials: boolean
  /**
   * Job aspect this labor belongs to. Blank / missing = shared across every
   * job-type profile. Specific ids (Demolition, Staircase, custom) pin the line.
   */
  aspectId?: string
}

export type AreaType = 'room' | 'closet' | 'staircase'

/**
 * A measured area of the job. Rooms and closets are measured by length x width;
 * staircases use steps/landings for millwork counts plus length/width for the
 * stair run and landingLength/landingWidth for landings (surface sq ft for
 * finishes and other profile materials). `complexity` is an extra percentage
 * of time added for difficult areas (e.g. 25 = +25%).
 *
 * A patch is a sub-area of a room/closet (`parentId` set): its sq ft buys
 * lumber/install labor but does not add to the parent room’s floor total or
 * refinish job sizing.
 */
export interface Area {
  id: string
  type: AreaType
  name: string
  /**
   * Job type for this specific area (e.g. Install, Refinish, Patch, Stairs).
   * Empty string falls back to the estimate's overall job type. Nested patches
   * (`parentId` set) are always treated as Patch.
   */
  jobType: string
  /**
   * When set, this area is a patch inside the parent room/closet. Patch sq ft
   * is nested under the parent and excluded from the job’s floor total.
   */
  parentId?: string
  complexity: number
  /**
   * Room / closet floor dimensions (feet). On staircases: stair-run length ×
   * width (surface area for finishes / profile materials).
   */
  length: number
  width: number
  /** Staircase rise counts (drives tread / riser / bullnose piece counts). */
  steps: number
  landings: number
  /**
   * Landing footprint (feet). Total landing area =
   * landings × landingLength × landingWidth.
   */
  landingLength?: number
  landingWidth?: number
  /**
   * Catalog lumber id for this patch. Auto-adds lumber/adhesive to Materials
   * sized from this patch's sq ft only.
   */
  lumberMaterialId?: string
}

/** Labor hours generated per unit of measured area. */
export interface AreaRates {
  /** Labor hours per 100 sq ft of floor area (rooms/closets). */
  hoursPer100SqFt: number
  hoursPerStair: number
  hoursPerLanding: number
}

/**
 * Material category. `lumber` and `adhesive` are reserved keys that drive
 * special behavior (auto-adhesive, install-only sizing); any other custom
 * string is treated as a plain category defined by the user.
 */
export type MaterialCategory = string

/**
 * A material selected on an estimate (snapshotted from the catalog so later
 * catalog edits don't change saved bids). Coverage-based quantities are
 * auto-calculated from square footage; `quantity` holds a manual override when
 * `autoQuantity` is false.
 */
export interface MaterialLine {
  id: string
  materialId: string
  name: string
  category: MaterialCategory
  unit: string
  unitPrice: number
  /** Usable square feet covered by one unit (0 = flat/manual quantity). */
  coverageSqFt: number
  /** Number of coats (finishes); multiplies coverage need. */
  coats: number
  /** Lumber board width in inches (drives auto-adhesive). */
  widthIn: number
  /** Supplier this material is sourced from (snapshot). */
  supplier: string
  /** When true, quantity is computed from square footage; else `quantity`. */
  autoQuantity: boolean
  quantity: number
  /** True for an adhesive line auto-added because of a wide lumber line. */
  autoAdded?: boolean
  /** Id of the lumber MaterialLine that triggered this auto-added adhesive. */
  sourceLineId?: string
  /** True for tread / riser / bullnose lines auto-added from staircase areas. */
  stairAuto?: boolean
  /** True for lumber/adhesive auto-added from a patch lumber pick. */
  patchAuto?: boolean
  /** When set, quantity sizes from this area's sq ft (patch lumber). */
  areaId?: string
  /** Stair millwork part type when this is a stair-auto (or stair catalog) line. */
  lumberPart?: 'flooring' | 'tread' | 'riser' | 'bullnose'
  /**
   * Job aspect this material belongs to. Blank / missing = shared across every
   * job-type profile. Specific ids pin optional packages (e.g. Staircase).
   */
  aspectId?: string
}

/**
 * Per-estimate catalog picks for stair millwork. Quantities still come from
 * staircase areas; empty ids fall back to the job flooring species.
 */
export interface StairPartSelection {
  treadMaterialId: string
  riserMaterialId: string
  bullnoseMaterialId: string
}

export type EstimateStatus =
  | 'draft'
  | 'sent'
  | 'deferred'
  | 'accepted'
  | 'done'
  | 'declined'

/** Won work — accepted bid or completed (done) job. */
export function isWonStatus(status: EstimateStatus): boolean {
  return status === 'accepted' || status === 'done'
}

/** Preset categories for long-horizon (extended) follow-ups. */
export const EXTENDED_FOLLOW_UP_CATEGORIES = [
  'Seasonal',
  'Deferred bid',
  'Maintenance',
  'Other',
] as const

export type ExtendedFollowUpCategory =
  (typeof EXTENDED_FOLLOW_UP_CATEGORIES)[number]

/**
 * Long-horizon customer outreach — e.g. “call this October”, “next year”,
 * or “wash and re-oil in 3 years”. Separate from the 7-day stale-bid queue.
 */
export interface ExtendedFollowUp {
  /** Category for grouping (Seasonal, Deferred bid, Maintenance, Other). */
  category: string
  /** ISO date (yyyy-mm-dd) when to start inquiring. */
  inquireDate: string
  /** What to ask about / reason for the follow-up. */
  description: string
  /**
   * When the inquiry was completed. Due queue hides the item until the
   * inquire date is changed (which clears this) or this is cleared.
   */
  completedAt?: number
}

/**
 * Alternate flooring lumber choice for a side-by-side comparison quote.
 * When 2+ options are set, the bid shows each option's grand total.
 */
export interface FloorOption {
  id: string
  /** Catalog MaterialDef id (flooring lumber). */
  materialId: string
  /** Optional override; default = lumberDisplayLabel from catalog. */
  label?: string
}

/** Site photo attached to a job estimate (stored as a data URL). */
export interface JobPhoto {
  id: string
  /** Original filename for display. */
  name: string
  /** Base64 data URL for the image. */
  dataUrl: string
  addedAt: number
}

/** Categories for documents attached to an estimate. */
export type JobFileKind = 'photo' | 'bid' | 'acceptance' | 'other'

export const JOB_FILE_KINDS: Array<{ kind: JobFileKind; label: string }> = [
  { kind: 'photo', label: 'Photos' },
  { kind: 'bid', label: 'Bids' },
  { kind: 'acceptance', label: 'Acceptance' },
  { kind: 'other', label: 'Other' },
]

/** Uploaded file attached to an estimate (stored as a data URL). */
export interface JobFile {
  id: string
  /** Original filename for display. */
  name: string
  /** MIME type, e.g. image/jpeg or application/pdf. */
  mimeType: string
  /** Base64 data URL. */
  dataUrl: string
  kind: JobFileKind
  addedAt: number
  /** Optional note (e.g. “signed acceptance”). */
  note?: string
  /** App-generated PDF vs user upload. */
  source?: 'generated' | 'upload'
}

/** Optional clause sections on the acceptance form / PDF. */
export type AcceptanceClauseKey =
  | 'warranty'
  | 'changes'
  | 'liability'
  | 'insurance'
  | 'subcontractors'
  | 'termination'
  | 'cleanup'

/** Editable / signed hardwood flooring acceptance agreement. */
export interface AcceptanceFormData {
  /** Prep, sanding, staining, finishing, etc. */
  scopeIncludes: string
  /** Material specifications text. */
  materialsSpecs: string
  depositAmount: number
  paymentDueDays: number
  lateFeePercent: number
  progressPayments: string
  warranty: string
  changes: string
  liability: string
  insurance: string
  subcontractors: string
  termination: string
  cleanup: string
  /**
   * Clause sections the user removed from this form (and PDF).
   * Text is kept so a section can be restored later.
   */
  omittedClauses?: AcceptanceClauseKey[]
  businessSignerName: string
  customerSignerName: string
  businessSignedAt: string
  customerSignedAt: string
  businessSignatureDataUrl: string
  customerSignatureDataUrl: string
  /**
   * When business signed and the form was prepared/sent for the customer
   * to sign (email or print). Does not mark the estimate accepted yet.
   */
  sentForSignatureAt?: number
  /**
   * Customer signed copy returned by email or physical delivery
   * (no on-screen customer signature required).
   */
  customerReturnedOffline?: boolean
  /** When customer signature is recorded and the job is marked accepted. */
  completedAt?: number
}

export interface Estimate {
  id: string
  status: EstimateStatus
  customer: Customer
  dates: EstimateDates
  job: JobInfo
  lineItems: LineItem[]
  /** Measured rooms, closets and staircases. */
  areas: Area[]
  /** Hourly rate applied to area-generated labor hours. */
  areaHourlyRate: number
  /** Snapshotted hours-per-unit rates used to compute area labor. */
  areaRates: AreaRates
  /** Selected materials (auto-calculated from square footage). */
  materials: MaterialLine[]
  /**
   * Catalog material ids the user removed from this estimate. Auto-seed /
   * profile sync will not re-add these until the user adds them again.
   */
  omittedMaterialIds?: string[]
  /**
   * Worksheet category keys (trimmed, lowercased names) the user removed.
   * Job-type / patch auto-sync will not re-add these until the user adds
   * them again via the worksheet picker.
   */
  omittedCategoryKeys?: string[]
  /**
   * Catalog picks for tread / riser / bullnose on this estimate.
   * Quantities auto-calculate from staircase areas.
   */
  stairParts: StairPartSelection
  /**
   * Alternate flooring lumber products for a comparison quote.
   * With 2+ options the bid shows side-by-side totals (no single chosen total).
   */
  floorOptions: FloorOption[]
  /**
   * Floor option id the customer chose after the bid was sent. When set,
   * that lumber (plus adhesives / stair millwork) is on `materials`.
   */
  acceptedFloorOptionId?: string
  /**
   * Catalog finish material id chosen under Floor Options. When set, that
   * finish product is on `materials` (other finish products are omitted).
   */
  acceptedFinishMaterialId?: string
  /**
   * Finish catalog ids checked to show on the customer bid (name + added
   * material price) so the client can compare finish options.
   */
  bidFinishMaterialIds?: string[]
  /**
   * Priced work packages (e.g. Demolition, Install & finish). When an optional
   * aspect has cost, the bid shows per-aspect prices and package totals.
   */
  jobAspects: JobAspect[]
  /**
   * Auto aspect ids the user deleted (e.g. Staircase, Install). Sync will not
   * recreate these until the estimate no longer needs them or they are cleared.
   */
  omittedAspectIds?: string[]
  /** Named groups for organizing job aspects on the bid (optional). */
  jobAspectGroups: JobAspectGroup[]
  /** Waste / overage percentage applied to coverage-based quantities. */
  wasteFactor: number
  /**
   * Number of weaves (lacing new install into an existing floor). Common on
   * refinish-plus-install jobs; each weave adds `hoursPerWeave` labor hours.
   */
  weaves: number
  /** Labor hours added per weave (snapshotted from settings, editable). */
  hoursPerWeave: number
  /**
   * Job-wide complexity modifier (%). Added on top of total labor hours
   * (worksheet + weaves), scaling labor cost by the same factor.
   */
  complexity: number
  /** Per-estimate financial overrides (snapshotted from settings when created, editable after). */
  taxRate: number
  /** @deprecated Ignored in totals; kept for older saved estimates. */
  markupRate: number
  minimumCharge: number
  /** @deprecated Ignored in totals; kept for older saved estimates. */
  tripFee: number
  /** Customer-facing bid line descriptions and per-estimate terms. */
  bid: BidCustomization
  /** Site / job photos for reference (legacy; migrated into `files`). */
  photos: JobPhoto[]
  /**
   * Bids, photos, acceptance docs, and other files for this job.
   * Stored locally with the estimate (not shown on the customer bid PDF).
   */
  files: JobFile[]
  /**
   * Timestamp of the last follow-up on a sent bid. Used to suppress stale-bid
   * reminders until the follow-up window elapses again.
   */
  lastFollowedUpAt?: number
  /** Note recorded with the most recent follow-up. */
  followUpNote?: string
  /**
   * Long-horizon follow-up (fall install, next year, wash & re-oil in 3 years).
   * Present when `inquireDate` is set; surfaces on Home once that date arrives.
   */
  extendedFollowUp?: ExtendedFollowUp
  /**
   * Internal notes for after the job is done — reminders for the next visit,
   * customer preferences, site quirks. Not shown on the customer bid.
   */
  futureNotes?: string
  /**
   * Signed (or draft) hardwood flooring acceptance agreement.
   * Completing saves a PDF into `files` with kind `acceptance`.
   */
  acceptance?: AcceptanceFormData
  createdAt: number
  /**
   * Wall-clock ms of the last local edit. Cloud sync keeps the copy with the
   * newer `updatedAt` (then higher `syncVersion` on a tie).
   */
  updatedAt: number
  /**
   * Monotonic edit counter for this job. Bumped on every local change so two
   * edits in the same millisecond still have a clear "most recent" winner.
   * Optional for older saved jobs; treated as 0 when missing.
   */
  syncVersion?: number
  /**
   * Bumped when job-type aspect/material tagging rules change so open estimates
   * re-run profile sync once (materials + aspect prices).
   */
  jobTypeAspectSyncRev?: number
}
