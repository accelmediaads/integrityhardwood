import { describe, expect, it } from 'vitest'
import { buildDefaultSettings } from '../data/defaultSettings'
import { lumberMaterialId } from './lumber'
import {
  acceptFloorOption,
  canAcceptFloorOption,
  canMarkBidAccepted,
  hasFloorOptionCompare,
  requiresLumberChoice,
  resolveFloorOptionTotals,
} from './floorOptions'
import { createDefaultBid } from './bidLines'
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
      jobType: 'Install',
      squareFeet: 1000,
      floorType: '',
      description: '',
      notes: '',
    },
    lineItems: [],
    areas: [],
    areaHourlyRate: 75,
    areaRates: { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 },
    materials: [],
    stairParts: { treadMaterialId: '', riserMaterialId: '', bullnoseMaterialId: '' },
    floorOptions: [],
    jobAspects: [],
    jobAspectGroups: [],
    wasteFactor: 0,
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

describe('resolveFloorOptionTotals', () => {
  it('returns different grand totals for oak vs maple at the same width', () => {
    const settings = buildDefaultSettings()
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const mapleId = lumberMaterialId('Maple', '1st Grade', 3.25)
    const oak = settings.materialCatalog.find((m) => m.id === oakId)
    const maple = settings.materialCatalog.find((m) => m.id === mapleId)
    expect(oak).toBeDefined()
    expect(maple).toBeDefined()
    expect(oak!.unitPrice).not.toBe(maple!.unitPrice)

    const estimate = makeEstimate({
      floorOptions: [
        { id: 'fo1', materialId: oakId },
        { id: 'fo2', materialId: mapleId },
      ],
    })

    const resolved = resolveFloorOptionTotals(estimate, settings)
    expect(resolved).toHaveLength(2)
    expect(resolved[0].label).toContain('Red Oak')
    expect(resolved[1].label).toContain('Maple')
    expect(resolved[0].grandTotal).not.toBe(resolved[1].grandTotal)
    // Maple is priced higher per sq ft → higher total for same area.
    expect(resolved[1].grandTotal).toBeGreaterThan(resolved[0].grandTotal)
  })

  it('uses custom labels when provided', () => {
    const settings = buildDefaultSettings()
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const estimate = makeEstimate({
      floorOptions: [{ id: 'fo1', materialId: oakId, label: 'Premium Oak' }],
    })
    const resolved = resolveFloorOptionTotals(estimate, settings)
    expect(resolved[0].label).toBe('Premium Oak')
  })
})

describe('hasFloorOptionCompare', () => {
  it('is true only with two or more options before a choice', () => {
    expect(hasFloorOptionCompare(makeEstimate({ floorOptions: [] }))).toBe(
      false,
    )
    expect(
      hasFloorOptionCompare(
        makeEstimate({
          floorOptions: [{ id: 'a', materialId: 'x' }],
        }),
      ),
    ).toBe(false)
    expect(
      hasFloorOptionCompare(
        makeEstimate({
          floorOptions: [
            { id: 'a', materialId: 'x' },
            { id: 'b', materialId: 'y' },
          ],
        }),
      ),
    ).toBe(true)
  })

  it('is false once a floor option is accepted', () => {
    expect(
      hasFloorOptionCompare(
        makeEstimate({
          floorOptions: [
            { id: 'a', materialId: 'x' },
            { id: 'b', materialId: 'y' },
          ],
          acceptedFloorOptionId: 'a',
        }),
      ),
    ).toBe(false)
  })
})

describe('canMarkBidAccepted', () => {
  it('allows accept when no floor options', () => {
    expect(canMarkBidAccepted(makeEstimate({ floorOptions: [] }))).toBe(true)
  })

  it('blocks accept until a floor option is chosen', () => {
    const estimate = makeEstimate({
      floorOptions: [
        { id: 'fo1', materialId: 'x' },
        { id: 'fo2', materialId: 'y' },
      ],
    })
    expect(requiresLumberChoice(estimate)).toBe(true)
    expect(canMarkBidAccepted(estimate)).toBe(false)
    expect(
      canMarkBidAccepted({
        ...estimate,
        acceptedFloorOptionId: 'fo1',
      }),
    ).toBe(true)
  })
})

describe('acceptFloorOption', () => {
  it('is blocked when declined', () => {
    const settings = buildDefaultSettings()
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const estimate = makeEstimate({
      status: 'declined',
      floorOptions: [{ id: 'fo1', materialId: oakId }],
    })
    expect(canAcceptFloorOption(estimate)).toBe(false)
    expect(acceptFloorOption(estimate, 'fo1', settings)).toBeNull()
  })

  it('applies lumber to materials from draft or sent', () => {
    const settings = buildDefaultSettings()
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const mapleId = lumberMaterialId('Maple', '1st Grade', 3.25)
    const estimate = makeEstimate({
      status: 'draft',
      floorOptions: [
        { id: 'fo1', materialId: oakId },
        { id: 'fo2', materialId: mapleId },
      ],
      materials: [
        {
          id: 'old',
          materialId: mapleId,
          name: 'Old Maple',
          category: 'lumber',
          unit: 'sf',
          unitPrice: 5,
          coverageSqFt: 1,
          coats: 1,
          widthIn: 3.25,
          supplier: '',
          autoQuantity: true,
          quantity: 0,
        },
      ],
    })

    expect(canAcceptFloorOption(estimate)).toBe(true)
    const result = acceptFloorOption(estimate, 'fo1', settings)
    expect(result).not.toBeNull()
    expect(result!.status).toBe('accepted')
    expect(result!.acceptedFloorOptionId).toBe('fo1')
    expect(result!.materials.some((m) => m.materialId === oakId)).toBe(true)
    expect(result!.materials.some((m) => m.materialId === mapleId)).toBe(false)
    expect(result!.job.floorType).toContain('Red Oak')
  })
})
