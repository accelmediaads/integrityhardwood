import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import {
  buildJobTypeRows,
  buildLaborMaterialsSplit,
  buildPipeline,
  buildSalesMetrics,
  buildSupplierSpend,
  buildTaxSummary,
} from './reportAnalytics'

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
    lineItems: [
      {
        id: 'li-1',
        category: 'Sanding',
        description: '',
        bidDescription: '',
        hours: 10,
        hourlyRate: 75,
        materials: 0,
        materialsPerSqFt: 0,
        hoursPer1000SqFt: 0,
        autoHours: false,
        hoursPerStair: 0,
        autoStairHours: false,
        autoMaterials: false,
      },
    ],
    areas: [],
    areaHourlyRate: 75,
    areaRates: {
      hoursPer100SqFt: 3,
      hoursPerStair: 0.25,
      hoursPerLanding: 0.5,
    },
    materials: [
      {
        id: 'mat-1',
        materialId: 'm1',
        name: 'Red Oak Select',
        category: 'lumber',
        unit: 'sqft',
        unitPrice: 5,
        coverageSqFt: 1,
        coats: 1,
        widthIn: 3.25,
        supplier: 'Rustic',
        quantity: 500,
        autoQuantity: false,
      },
    ],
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
    bid: { terms: '', lines: [] },
    photos: [],
    files: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('reportAnalytics', () => {
  it('builds pipeline buckets including awaiting signature', () => {
    const list = [
      baseEstimate({ id: 'a', status: 'draft' }),
      baseEstimate({
        id: 'b',
        status: 'sent',
        acceptance: {
          scopeIncludes: '',
          materialsSpecs: '',
          depositAmount: 0,
          paymentDueDays: 15,
          lateFeePercent: 0,
          progressPayments: '',
          warranty: '',
          changes: '',
          liability: '',
          insurance: '',
          subcontractors: '',
          termination: '',
          cleanup: '',
          businessSignerName: 'Biz',
          customerSignerName: 'Cust',
          businessSignedAt: '2026-07-01',
          customerSignedAt: '',
          businessSignatureDataUrl: 'data:image/png;base64,xx',
          customerSignatureDataUrl: '',
          sentForSignatureAt: Date.now(),
        },
      }),
      baseEstimate({ id: 'c', status: 'accepted' }),
    ]
    const pipeline = buildPipeline(list)
    const awaiting = pipeline.find((p) => p.status === 'awaiting_signature')
    expect(awaiting?.count).toBe(1)
    expect(pipeline.find((p) => p.status === 'accepted')?.count).toBe(1)
  })

  it('summarizes job types with win rate', () => {
    const rows = buildJobTypeRows([
      baseEstimate({ id: '1', status: 'accepted', job: { ...baseEstimate().job, jobType: 'Install' } }),
      baseEstimate({ id: '2', status: 'declined', job: { ...baseEstimate().job, jobType: 'Install' } }),
      baseEstimate({ id: '3', status: 'accepted', job: { ...baseEstimate().job, jobType: 'Refinish' } }),
    ])
    const install = rows.find((r) => r.jobType === 'Install')
    expect(install?.bids).toBe(2)
    expect(install?.winRate).toBe(0.5)
  })

  it('splits labor and materials on accepted jobs', () => {
    const split = buildLaborMaterialsSplit([
      baseEstimate({ id: '1', status: 'accepted' }),
      baseEstimate({ id: '2', status: 'draft' }),
    ])
    expect(split.laborTotal).toBeGreaterThan(0)
    expect(split.materialsTotal).toBeGreaterThan(0)
    expect(split.laborHours).toBe(10)
  })

  it('groups supplier spend for accepted jobs', () => {
    const rows = buildSupplierSpend([
      baseEstimate({ id: '1', status: 'accepted' }),
    ])
    expect(rows[0]?.supplier).toBe('Rustic')
    expect(rows[0]?.cost).toBeGreaterThan(0)
  })

  it('builds tax summary', () => {
    const tax = buildTaxSummary([baseEstimate({ id: '1', status: 'accepted' })])
    expect(tax.acceptedJobs).toBe(1)
    expect(tax.grandTotal).toBeGreaterThan(0)
  })

  it('computes average bid size', () => {
    const metrics = buildSalesMetrics([
      baseEstimate({ id: '1', status: 'accepted' }),
      baseEstimate({ id: '2', status: 'sent' }),
    ])
    expect(metrics.avgBidSize).toBeGreaterThan(0)
  })
})
