import { describe, expect, it } from 'vitest'
import { buildDefaultSettings } from '../data/defaultSettings'
import { createDefaultBid } from './bidLines'
import {
  acceptFinish,
  finishAddedPrice,
  hasFinishOptionCompare,
  isFinishProduct,
  resolveBidFinishOptions,
  resolveFinishChoices,
  unacceptFinish,
} from './finishOptions'
import type { Estimate } from '../types/estimate'

function makeEstimate(partial: Partial<Estimate> = {}): Estimate {
  return {
    id: 'e1',
    status: 'draft',
    customer: {
      name: '',
      address: '',
      city: '',
      state: '',
      zip: '',
      phone: '',
      email: '',
    },
    dates: { estimateDate: '', startDate: '', completionDate: '' },
    job: {
      jobType: 'Refinish',
      squareFeet: 1000,
      floorType: '',
      description: '',
      notes: '',
    },
    lineItems: [],
    areas: [
      {
        id: 'a1',
        type: 'room',
        name: 'Living',
        jobType: 'Refinish',
        complexity: 0,
        length: 20,
        width: 25,
        steps: 0,
        landings: 0,
        landingLength: 0,
        landingWidth: 0,
      },
    ],
    areaHourlyRate: 75,
    areaRates: { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 },
    materials: [],
    stairParts: { treadMaterialId: '', riserMaterialId: '', bullnoseMaterialId: '' },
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
    bid: createDefaultBid(buildDefaultSettings()),
    photos: [],
    files: [],
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  }
}

describe('finishOptions', () => {
  it('lists finish products with positive added prices for a sized job', () => {
    const settings = buildDefaultSettings()
    const estimate = makeEstimate()
    const choices = resolveFinishChoices(estimate, settings)
    expect(choices.length).toBeGreaterThan(0)
    expect(choices.every((c) => isFinishProduct(
      settings.materialCatalog.find((m) => m.id === c.materialId)!,
    ))).toBe(true)
    const wb = choices.find((c) => c.materialId === 'mat_wb_poly')
    expect(wb).toBeDefined()
    expect(wb!.addedPrice).toBeGreaterThan(0)
  })

  it('acceptFinish swaps finish lines and omits other finishes', () => {
    const settings = buildDefaultSettings()
    const estimate = makeEstimate({
      materials: [
        {
          id: 'ml1',
          materialId: 'mat_ob_poly',
          name: 'Oil-Based Poly',
          category: 'finish',
          unit: 'gallon',
          unitPrice: 45,
          coverageSqFt: 500,
          coats: 3,
          quantity: 1,
          autoQuantity: true,
          widthIn: 0,
          supplier: '',
        },
        {
          id: 'ml2',
          materialId: 'mat_sandpaper',
          name: 'Sandpaper',
          category: 'abrasive',
          unit: 'each',
          unitPrice: 5,
          coverageSqFt: 50,
          coats: 1,
          quantity: 1,
          autoQuantity: true,
          widthIn: 0,
          supplier: '',
        },
      ],
      omittedMaterialIds: [],
    })

    const result = acceptFinish(estimate, 'mat_wb_poly', settings)
    expect(result).not.toBeNull()
    expect(result!.acceptedFinishMaterialId).toBe('mat_wb_poly')
    expect(result!.materials.some((m) => m.materialId === 'mat_wb_poly')).toBe(
      true,
    )
    expect(result!.materials.some((m) => m.materialId === 'mat_ob_poly')).toBe(
      false,
    )
    expect(result!.materials.some((m) => m.category === 'abrasive')).toBe(true)
    expect(result!.omittedMaterialIds).toContain('mat_ob_poly')
    expect(result!.omittedMaterialIds).not.toContain('mat_wb_poly')
  })

  it('finishAddedPrice differs between products', () => {
    const settings = buildDefaultSettings()
    const estimate = makeEstimate()
    const wb = settings.materialCatalog.find((m) => m.id === 'mat_wb_poly')!
    const ob = settings.materialCatalog.find((m) => m.id === 'mat_ob_poly')!
    expect(finishAddedPrice(estimate, wb, settings)).not.toBe(
      finishAddedPrice(estimate, ob, settings),
    )
  })

  it('resolveBidFinishOptions only returns checked finishes', () => {
    const settings = buildDefaultSettings()
    const estimate = makeEstimate({
      bidFinishMaterialIds: ['mat_wb_poly', 'mat_ob_poly'],
    })
    const bid = resolveBidFinishOptions(estimate, settings)
    expect(bid.map((c) => c.materialId).sort()).toEqual(
      ['mat_ob_poly', 'mat_wb_poly'].sort(),
    )
    expect(hasFinishOptionCompare(estimate)).toBe(true)
    expect(
      hasFinishOptionCompare({
        ...estimate,
        acceptedFinishMaterialId: 'mat_wb_poly',
      }),
    ).toBe(false)
  })

  it('unacceptFinish clears selection and removes finish lines', () => {
    const settings = buildDefaultSettings()
    const estimate = makeEstimate({
      acceptedFinishMaterialId: 'mat_wb_poly',
      materials: [
        {
          id: 'ml1',
          materialId: 'mat_wb_poly',
          name: 'Waterborne Poly',
          category: 'finish',
          unit: 'gallon',
          unitPrice: 65,
          coverageSqFt: 450,
          coats: 3,
          quantity: 1,
          autoQuantity: true,
          widthIn: 0,
          supplier: '',
        },
      ],
      omittedMaterialIds: ['mat_ob_poly'],
    })
    const result = unacceptFinish(estimate, settings)
    expect(result.acceptedFinishMaterialId).toBeUndefined()
    expect(result.materials.some((m) => m.category === 'finish')).toBe(false)
    expect(result.omittedMaterialIds).toContain('mat_wb_poly')
    expect(result.omittedMaterialIds).toContain('mat_ob_poly')
  })
})
