import type {
  AcceptanceClauseKey,
  AcceptanceFormData,
  Estimate,
} from '../types/estimate'
import type {
  AcceptanceDefaults,
  CompanyProfile,
  Settings,
} from '../types/settings'
import { computeTotals, formatMoney } from './calc'
import { resolveBidLines } from './bidLines'
import { todayIso } from '../utils/date'

export type { AcceptanceClauseKey, AcceptanceFormData }

/** Clause cards shown on the acceptance form (and matching PDF sections). */
export const ACCEPTANCE_CLAUSE_SECTIONS: ReadonlyArray<{
  key: AcceptanceClauseKey
  title: string
}> = [
  { key: 'warranty', title: 'Warranties' },
  { key: 'changes', title: 'Changes' },
  { key: 'liability', title: 'Liability' },
  { key: 'insurance', title: 'Insurance' },
  { key: 'subcontractors', title: 'Subcontractors' },
  { key: 'termination', title: 'Termination' },
  { key: 'cleanup', title: 'Cleanup' },
]

export function isClauseOmitted(
  form: AcceptanceFormData,
  key: AcceptanceClauseKey,
): boolean {
  return Boolean(form.omittedClauses?.includes(key))
}

export function omitAcceptanceClause(
  form: AcceptanceFormData,
  key: AcceptanceClauseKey,
): AcceptanceFormData {
  if (isClauseOmitted(form, key)) return form
  return {
    ...form,
    omittedClauses: [...(form.omittedClauses ?? []), key],
  }
}

export function restoreAcceptanceClause(
  form: AcceptanceFormData,
  key: AcceptanceClauseKey,
): AcceptanceFormData {
  const next = (form.omittedClauses ?? []).filter((k) => k !== key)
  return {
    ...form,
    omittedClauses: next.length > 0 ? next : undefined,
  }
}

export const DEFAULT_ACCEPTANCE_CLAUSES = {
  scopeIncludes:
    'site prep, sanding, staining (if specified), and finishing as described in the bid. ' +
    'Dust will be kept to a very minimal. Typical on-site work is about a 5–6 day process. ' +
    'Wood flooring needs to acclimate for about a week prior to installation. ' +
    'Customer may want to be out of the home during final sanding and finishing stages, ' +
    'as there will be periods when the flooring is not accessible',
  progressPayments:
    'A ½ (50%) deposit is required once flooring is delivered. ' +
    'Progress payments as agreed; balance due on completion',
  paymentDueDays: 15,
  lateFeePercent: 1.5,
  depositPercent: 0.5,
  warranty: '1-year workmanship warranty on labor performed under this agreement',
  changes:
    'Changes require written approval. Extra work may incur additional cost and schedule adjustment',
  liability:
    'Contractor liability is limited to the contract value. No indirect, incidental, or consequential damages. Customer indemnifies Contractor for pre-existing conditions and latent defects not caused by Contractor',
  insurance:
    'Business carries commercial general liability insurance. Subcontractors, if any, are insured per their agreements',
  subcontractors:
    'Any subcontractors used will be identified to Customer and remain responsible under these terms',
  termination:
    'Either party may terminate for material breach after written notice and opportunity to cure. Deposit may be applied to costs incurred; unused balance refunded less reasonable termination fees',
  cleanup:
    'Dust will be kept to a very minimal. Contractor is responsible for job-site cleanup of work-related debris',
} as const

/** Built-in acceptance defaults (also seeds Settings). */
export function buildDefaultAcceptanceDefaults(): AcceptanceDefaults {
  return {
    scopeIncludes: DEFAULT_ACCEPTANCE_CLAUSES.scopeIncludes,
    progressPayments: DEFAULT_ACCEPTANCE_CLAUSES.progressPayments,
    paymentDueDays: DEFAULT_ACCEPTANCE_CLAUSES.paymentDueDays,
    lateFeePercent: DEFAULT_ACCEPTANCE_CLAUSES.lateFeePercent,
    depositPercent: DEFAULT_ACCEPTANCE_CLAUSES.depositPercent,
    warranty: DEFAULT_ACCEPTANCE_CLAUSES.warranty,
    changes: DEFAULT_ACCEPTANCE_CLAUSES.changes,
    liability: DEFAULT_ACCEPTANCE_CLAUSES.liability,
    insurance: DEFAULT_ACCEPTANCE_CLAUSES.insurance,
    subcontractors: DEFAULT_ACCEPTANCE_CLAUSES.subcontractors,
    termination: DEFAULT_ACCEPTANCE_CLAUSES.termination,
    cleanup: DEFAULT_ACCEPTANCE_CLAUSES.cleanup,
  }
}

/** Merge persisted / partial acceptance defaults with built-ins. */
export function normalizeAcceptanceDefaults(
  value?: Partial<AcceptanceDefaults> | null,
): AcceptanceDefaults {
  const base = buildDefaultAcceptanceDefaults()
  if (!value) return base
  return {
    scopeIncludes: value.scopeIncludes ?? base.scopeIncludes,
    progressPayments: value.progressPayments ?? base.progressPayments,
    paymentDueDays: value.paymentDueDays ?? base.paymentDueDays,
    lateFeePercent: value.lateFeePercent ?? base.lateFeePercent,
    depositPercent:
      value.depositPercent != null && value.depositPercent >= 0
        ? value.depositPercent
        : base.depositPercent,
    warranty: value.warranty ?? base.warranty,
    changes: value.changes ?? base.changes,
    liability: value.liability ?? base.liability,
    insurance: value.insurance ?? base.insurance,
    subcontractors: value.subcontractors ?? base.subcontractors,
    termination: value.termination ?? base.termination,
    cleanup: value.cleanup ?? base.cleanup,
  }
}

/** Prior default wording — replaced when opening an unsigned draft. */
const LEGACY_ACCEPTANCE_CLAUSES = {
  scopeIncludes:
    'site prep, sanding, staining (if specified), and finishing as described in the bid',
  progressPayments:
    'Deposit due to schedule; progress payments as agreed; balance due on completion',
  cleanup: 'Contractor is responsible for job-site cleanup of work-related debris',
} as const

function refreshClause(
  current: string | undefined,
  legacy: string,
  next: string,
): string {
  const trimmed = (current ?? '').trim()
  if (!trimmed || trimmed === legacy) return next
  return current ?? next
}

/**
 * Acceptance "scope includes" text from this job's Bid Worksheet lines
 * (same lines shown on the customer bid).
 */
export function scopeIncludesFromBidLines(estimate: Estimate): string {
  return resolveBidLines(estimate)
    .map((line) =>
      line.description ? `${line.title} — ${line.description}` : line.title,
    )
    .join('\n')
}

function formatPartyBlock(
  name: string,
  address: string,
  city: string,
  state: string,
  zip: string,
  phone: string,
  email: string,
): string {
  const lines = [
    name.trim() || '—',
    [address, [city, state].filter(Boolean).join(', '), zip]
      .filter(Boolean)
      .join(', '),
    [phone, email].filter(Boolean).join(' · '),
  ].filter(Boolean)
  return lines.join('\n')
}

function materialsSpecsFromEstimate(estimate: Estimate): string {
  const lines = estimate.materials
    .filter((m) => !m.autoAdded)
    .map((m) => {
      const bits = [m.name]
      if (m.widthIn > 0) bits.push(`${m.widthIn}"`)
      if (m.supplier) bits.push(m.supplier)
      return bits.join(' · ')
    })
  if (lines.length === 0) {
    return estimate.job.floorType
      ? `Flooring: ${estimate.job.floorType}`
      : 'As specified in the bid / materials list'
  }
  return lines.join('; ')
}

export function buildAcceptanceDraft(
  estimate: Estimate,
  settings: Settings,
  existing?: AcceptanceFormData | null,
): AcceptanceFormData {
  const totals = computeTotals(estimate)
  const defaults = normalizeAcceptanceDefaults(settings.acceptanceDefaults)
  const fromBid = scopeIncludesFromBidLines(estimate)
  const depositPct =
    defaults.depositPercent > 1
      ? defaults.depositPercent / 100
      : defaults.depositPercent
  const depositDefault =
    Math.round(totals.grandTotal * depositPct * 100) / 100
  const base: AcceptanceFormData = {
    scopeIncludes: fromBid || defaults.scopeIncludes,
    materialsSpecs: materialsSpecsFromEstimate(estimate),
    depositAmount: depositDefault,
    paymentDueDays: defaults.paymentDueDays,
    lateFeePercent: defaults.lateFeePercent,
    progressPayments: defaults.progressPayments,
    warranty: defaults.warranty,
    changes: defaults.changes,
    liability: defaults.liability,
    insurance: defaults.insurance,
    subcontractors: defaults.subcontractors,
    termination: defaults.termination,
    cleanup: defaults.cleanup,
    businessSignerName: settings.company.name || '',
    customerSignerName: estimate.customer.name || '',
    businessSignedAt: '',
    customerSignedAt: '',
    businessSignatureDataUrl: '',
    customerSignatureDataUrl: '',
  }
  if (!existing) return base
  // Forms already sent or completed keep their exact wording.
  if (existing.completedAt || existing.sentForSignatureAt) {
    return {
      ...base,
      ...existing,
      materialsSpecs: existing.materialsSpecs?.trim()
        ? existing.materialsSpecs
        : base.materialsSpecs,
      businessSignerName:
        existing.businessSignerName || base.businessSignerName,
      customerSignerName:
        existing.customerSignerName || base.customerSignerName,
    }
  }
  return {
    ...base,
    ...existing,
    // Always mirror this job's Bid Worksheet lines while unsigned.
    scopeIncludes: base.scopeIncludes,
    progressPayments: refreshClause(
      existing.progressPayments,
      LEGACY_ACCEPTANCE_CLAUSES.progressPayments,
      defaults.progressPayments,
    ),
    cleanup: refreshClause(
      existing.cleanup,
      LEGACY_ACCEPTANCE_CLAUSES.cleanup,
      defaults.cleanup,
    ),
    // Keep live materials specs if never customized (empty) — otherwise preserve edit.
    materialsSpecs: existing.materialsSpecs?.trim()
      ? existing.materialsSpecs
      : base.materialsSpecs,
    businessSignerName:
      existing.businessSignerName || base.businessSignerName,
    customerSignerName:
      existing.customerSignerName || base.customerSignerName,
  }
}

export function companyPartyText(company: CompanyProfile): string {
  return formatPartyBlock(
    company.name,
    company.address,
    company.city,
    company.state,
    company.zip,
    company.phone,
    company.email,
  )
}

export function customerPartyText(estimate: Estimate): string {
  const c = estimate.customer
  return formatPartyBlock(
    c.name,
    c.address,
    c.city,
    c.state,
    c.zip,
    c.phone,
    c.email,
  )
}

export function acceptanceScopeSummary(estimate: Estimate): {
  jobType: string
  squareFeet: number
  address: string
} {
  const totals = computeTotals(estimate)
  const sqFt =
    estimate.areas.length > 0 ? totals.areaSquareFeet : estimate.job.squareFeet
  const address = [
    estimate.customer.address,
    [estimate.customer.city, estimate.customer.state]
      .filter(Boolean)
      .join(', '),
    estimate.customer.zip,
  ]
    .filter(Boolean)
    .join(', ')
  return {
    jobType: estimate.job.jobType || 'hardwood flooring work',
    squareFeet: sqFt,
    address: address || 'the job site address listed above',
  }
}

export function businessSigned(form: AcceptanceFormData): boolean {
  return Boolean(
    form.businessSignatureDataUrl && form.businessSignerName.trim(),
  )
}

/** Customer signed on-screen or returned a signed copy offline. */
export function customerAcknowledged(form: AcceptanceFormData): boolean {
  if (form.customerReturnedOffline) return true
  return Boolean(
    form.customerSignatureDataUrl && form.customerSignerName.trim(),
  )
}

/** Fully accepted: business signed and customer signed/returned. */
export function readyToAccept(form: AcceptanceFormData): boolean {
  return businessSigned(form) && customerAcknowledged(form)
}

/** @deprecated Prefer readyToAccept — kept for any older call sites. */
export function bothPartiesSigned(form: AcceptanceFormData): boolean {
  return readyToAccept(form)
}

export function markSignedToday(
  form: AcceptanceFormData,
  party: 'business' | 'customer',
  signatureDataUrl: string,
): AcceptanceFormData {
  const today = todayIso()
  if (party === 'business') {
    return {
      ...form,
      businessSignatureDataUrl: signatureDataUrl,
      businessSignedAt: form.businessSignedAt || today,
    }
  }
  return {
    ...form,
    customerSignatureDataUrl: signatureDataUrl,
    customerSignedAt: form.customerSignedAt || today,
  }
}

export function formatAcceptanceMoney(n: number): string {
  return formatMoney(n)
}
