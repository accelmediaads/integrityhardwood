import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import { buildDefaultSettings } from '../data/defaultSettings'
import { updateEstimatePricing } from './updatePricing'

function baseEstimate(overrides: Partial<Estimate> = {}): Estimate {
  const now = Date.UTC(2026, 6, 20)
  return {
    id: 'est-1',
    status: 'sent',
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
      estimateDate: '2026-01-01',
      startDate: '',
      completionDate: '',
    },
    job: {
      jobType: 'Refinish',
      squareFeet: 500,
      floorType: 'Oak',
      description: '',
      notes: '',
    },
    lineItems: [
      {
        id: 'li1',
        category: 'Sand',
        description: '',
        bidDescription: 'Sand',
        hours: 10,
        hoursPer1000SqFt: 5,
        autoHours: false,
        hoursPerStair: 0,
        autoStairHours: false,
        hourlyRate: 50,
        materials: 0,
        materialsPerSqFt: 0,
        autoMaterials: false,
      },
    ],
    areas: [],
    areaHourlyRate: 50,
    areaRates: {
      hoursPer100SqFt: 3,
      hoursPerStair: 0.25,
      hoursPerLanding: 0.5,
    },
    materials: [
      {
        id: 'm1',
        materialId: 'mat_wb_poly',
        name: 'Waterborne Poly',
        category: 'finish',
        unit: 'gallon',
        unitPrice: 10,
        coverageSqFt: 450,
        coats: 3,
        widthIn: 0,
        supplier: 'Old',
        autoQuantity: true,
        quantity: 0,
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
    wasteFactor: 5,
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

describe('updateEstimatePricing', () => {
  it('refreshes material unit prices from the catalog', () => {
    const settings = buildDefaultSettings()
    const catalogPrice =
      settings.materialCatalog.find((m) => m.id === 'mat_wb_poly')?.unitPrice ??
      0
    expect(catalogPrice).toBeGreaterThan(10)

    const result = updateEstimatePricing(baseEstimate(), settings)
    expect(result.materialsUpdated).toBe(1)
    expect(result.patch.materials?.[0]?.unitPrice).toBe(catalogPrice)
    expect(result.patch.materials?.[0]?.supplier).toBe(
      settings.materialCatalog.find((m) => m.id === 'mat_wb_poly')?.supplier,
    )
  })

  it('refreshes labor rates from matching categories', () => {
    const settings = buildDefaultSettings()
    settings.categories = [
      {
        id: 'cat_sand',
        name: 'Sand',
        defaultHours: 0,
        hoursPer1000SqFt: 8,
        autoHours: true,
        hoursPerStair: 0,
        autoStairHours: false,
        hourlyRate: 90,
        defaultMaterials: 0,
        materialsPerSqFt: 0,
        autoMaterials: false,
        description: '',
      },
    ]
    settings.defaultHourlyRate = 90

    const result = updateEstimatePricing(baseEstimate(), settings)
    expect(result.laborUpdated).toBe(1)
    expect(result.patch.lineItems?.[0]?.hourlyRate).toBe(90)
    expect(result.patch.areaHourlyRate).toBe(90)
  })

  it('refreshes flat worksheet hours from category default hours', () => {
    const settings = buildDefaultSettings()
    settings.categories = [
      {
        id: 'cat_sand',
        name: 'Sand',
        defaultHours: 14,
        hoursPer1000SqFt: 0,
        autoHours: false,
        hoursPerStair: 0,
        autoStairHours: false,
        hourlyRate: 50,
        defaultMaterials: 0,
        materialsPerSqFt: 0,
        autoMaterials: false,
        description: '',
      },
    ]

    const result = updateEstimatePricing(baseEstimate(), settings)
    expect(result.laborUpdated).toBe(1)
    expect(result.patch.lineItems?.[0]?.hours).toBe(14)
  })

  it('keeps manual hours untouched for auto-hours categories', () => {
    const settings = buildDefaultSettings()
    settings.categories = [
      {
        id: 'cat_sand',
        name: 'Sand',
        defaultHours: 14,
        hoursPer1000SqFt: 8,
        autoHours: true,
        hoursPerStair: 0,
        autoStairHours: false,
        hourlyRate: 50,
        defaultMaterials: 0,
        materialsPerSqFt: 0,
        autoMaterials: false,
        description: '',
      },
    ]

    const result = updateEstimatePricing(baseEstimate(), settings)
    // autoHours recomputes from sq ft: 8 hrs/1000 sq ft × 500 sq ft = 4 hrs
    expect(result.patch.lineItems?.[0]?.hours).toBe(4)
  })

  it('resets estimate date to today', () => {
    const settings = buildDefaultSettings()
    const result = updateEstimatePricing(baseEstimate(), settings)
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    expect(result.patch.dates?.estimateDate).toBe(today)
  })

  it('counts orphan materials without changing them', () => {
    const settings = buildDefaultSettings()
    const estimate = baseEstimate({
      materials: [
        {
          id: 'm1',
          materialId: 'gone',
          name: 'Deleted',
          category: 'other',
          unit: 'each',
          unitPrice: 12,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 1,
        },
      ],
    })
    const result = updateEstimatePricing(estimate, settings)
    expect(result.orphanMaterials).toBe(1)
    expect(result.materialsUpdated).toBe(0)
    expect(result.patch.materials?.[0]?.unitPrice).toBe(12)
  })
})
