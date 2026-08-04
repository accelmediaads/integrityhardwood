import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import { buildDefaultSettings } from '../data/defaultSettings'
import {
  buildAcceptanceDraft,
  isClauseOmitted,
  omitAcceptanceClause,
  restoreAcceptanceClause,
  scopeIncludesFromBidLines,
} from './acceptanceForm'

function baseEstimate(overrides: Partial<Estimate> = {}): Estimate {
  const now = Date.UTC(2026, 6, 20)
  return {
    id: 'est-1',
    status: 'draft',
    customer: {
      name: 'Alice Smith',
      address: '1 Oak St',
      city: 'Portland',
      state: 'OR',
      zip: '97201',
      phone: '555-0100',
      email: 'a@example.com',
    },
    dates: {
      estimateDate: '2026-07-01',
      startDate: '',
      completionDate: '',
    },
    job: {
      jobType: 'Refinish',
      squareFeet: 500,
      floorType: 'Oak',
      description: 'Sand and finish',
      notes: '',
    },
    lineItems: [],
    areas: [],
    areaHourlyRate: 75,
    areaRates: {
      hoursPer100SqFt: 3,
      hoursPerStair: 0.25,
      hoursPerLanding: 0.5,
    },
    materials: [],
    stairParts: {
      treadMaterialId: '',
      riserMaterialId: '',
      bullnoseMaterialId: '',
    },
    floorOptions: [],
    jobAspects: [],
    jobAspectGroups: [],
    wasteFactor: 10,
    weaves: 0,
    hoursPerWeave: 2.5,
    complexity: 0,
    taxRate: 0,
    markupRate: 0,
    minimumCharge: 0,
    tripFee: 0,
    bid: {
      terms: '',
      lines: [
        {
          id: 'bl1',
          title: 'Labor',
          description: 'Sanding & refinishing',
        },
        {
          id: 'bl2',
          title: 'Materials & Supplies',
          description: '',
        },
      ],
    },
    photos: [],
    files: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('scopeIncludesFromBidLines', () => {
  it('formats visible bid lines', () => {
    expect(scopeIncludesFromBidLines(baseEstimate())).toBe(
      'Labor — Sanding & refinishing\nMaterials & Supplies',
    )
  })

  it('skips hidden lines', () => {
    const estimate = baseEstimate({
      bid: {
        terms: '',
        lines: [
          { id: 'bl1', title: 'Labor', description: 'Work', hidden: true },
          { id: 'bl2', title: 'Visible', description: '' },
        ],
      },
    })
    expect(scopeIncludesFromBidLines(estimate)).toBe('Visible')
  })
})

describe('buildAcceptanceDraft scope', () => {
  it('seeds scope includes from the job bid lines', () => {
    const draft = buildAcceptanceDraft(baseEstimate(), buildDefaultSettings())
    expect(draft.scopeIncludes).toBe(
      'Labor — Sanding & refinishing\nMaterials & Supplies',
    )
  })

  it('refreshes unsigned drafts from current bid lines', () => {
    const estimate = baseEstimate()
    const settings = buildDefaultSettings()
    const existing = buildAcceptanceDraft(estimate, settings)
    existing.scopeIncludes = 'old custom wording that matches defaults no'
    // Still unsigned — should replace with bid lines
    const next = buildAcceptanceDraft(estimate, settings, {
      ...existing,
      scopeIncludes: 'stale text',
    })
    expect(next.scopeIncludes).toBe(
      'Labor — Sanding & refinishing\nMaterials & Supplies',
    )
  })

  it('keeps scope on sent forms', () => {
    const estimate = baseEstimate()
    const settings = buildDefaultSettings()
    const next = buildAcceptanceDraft(estimate, settings, {
      ...buildAcceptanceDraft(estimate, settings),
      scopeIncludes: 'locked wording',
      sentForSignatureAt: Date.now(),
    })
    expect(next.scopeIncludes).toBe('locked wording')
  })
})

describe('omittedClauses', () => {
  it('omits and restores a clause without clearing its text', () => {
    const draft = buildAcceptanceDraft(baseEstimate(), buildDefaultSettings())
    const omitted = omitAcceptanceClause(draft, 'warranty')
    expect(isClauseOmitted(omitted, 'warranty')).toBe(true)
    expect(omitted.warranty).toBe(draft.warranty)
    const restored = restoreAcceptanceClause(omitted, 'warranty')
    expect(isClauseOmitted(restored, 'warranty')).toBe(false)
    expect(restored.omittedClauses).toBeUndefined()
  })

  it('preserves omittedClauses when rebuilding an unsigned draft', () => {
    const estimate = baseEstimate()
    const settings = buildDefaultSettings()
    const existing = omitAcceptanceClause(
      buildAcceptanceDraft(estimate, settings),
      'liability',
    )
    const next = buildAcceptanceDraft(estimate, settings, existing)
    expect(next.omittedClauses).toEqual(['liability'])
  })
})
