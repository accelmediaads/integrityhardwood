import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import {
  customRange,
  filterEstimatesByRange,
  fiscalQuarterRange,
  monthRange,
  shiftFiscalQuarter,
  summarizeEstimates,
  yearRange,
} from './reportPeriod'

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
    bid: { terms: '', lines: [] },
    photos: [],
    files: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('reportPeriod', () => {
  it('builds month and year ranges', () => {
    expect(monthRange('2026-07')).toMatchObject({
      startIso: '2026-07-01',
      endIso: '2026-07-31',
    })
    expect(yearRange('2026')).toMatchObject({
      startIso: '2026-01-01',
      endIso: '2026-12-31',
    })
  })

  it('builds fiscal quarter ranges', () => {
    expect(fiscalQuarterRange(2026, 3)).toMatchObject({
      startIso: '2026-07-01',
      endIso: '2026-09-30',
      label: 'Q3 2026 (Jul–Sep)',
    })
    expect(shiftFiscalQuarter(2026, 1, -1)).toEqual({
      year: 2025,
      quarter: 4,
    })
    expect(shiftFiscalQuarter(2025, 4, 1)).toEqual({
      year: 2026,
      quarter: 1,
    })
  })

  it('normalizes custom range order', () => {
    expect(customRange('2026-08-01', '2026-07-01')).toMatchObject({
      startIso: '2026-07-01',
      endIso: '2026-08-01',
    })
  })

  it('filters and summarizes by range', () => {
    const list = [
      baseEstimate({
        id: 'in',
        status: 'accepted',
        dates: {
          estimateDate: '2026-07-15',
          startDate: '',
          completionDate: '',
        },
        lineItems: [
          {
            id: 'li',
            category: 'Sand',
            description: '',
            bidDescription: 'Sand',
            hours: 10,
            hoursPer1000SqFt: 0,
            autoHours: false,
            hoursPerStair: 0,
            autoStairHours: false,
            hourlyRate: 75,
            materials: 0,
            materialsPerSqFt: 0,
            autoMaterials: false,
          },
        ],
      }),
      baseEstimate({
        id: 'out',
        dates: {
          estimateDate: '2026-08-01',
          startDate: '',
          completionDate: '',
        },
      }),
    ]
    const filtered = filterEstimatesByRange(list, monthRange('2026-07'))
    expect(filtered.map((e) => e.id)).toEqual(['in'])
    const summary = summarizeEstimates(filtered, '2026-07', 'July 2026')
    expect(summary.accepted).toBe(1)
    expect(summary.acceptedRevenue).toBe(750)
  })
})
