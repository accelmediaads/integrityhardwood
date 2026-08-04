import { describe, expect, it } from 'vitest'
import { createDefaultBid } from './bidLines'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area, Estimate, LineItem } from '../types/estimate'
import {
  hasMixedInstallRefinishRooms,
  resolveRoomScenarioTotals,
} from './roomScenarios'

function makeArea(partial: Partial<Area> & Pick<Area, 'id' | 'jobType'>): Area {
  return {
    type: 'room',
    name: partial.name ?? partial.id,
    complexity: 0,
    length: 10,
    width: 10,
    steps: 0,
    landings: 0,
    ...partial,
  }
}

function makeItem(partial: Partial<LineItem>): LineItem {
  return {
    id: 'x',
    category: 'test',
    description: '',
    bidDescription: '',
    hours: 0,
    hoursPer1000SqFt: 0,
    autoHours: false,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: 100,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    ...partial,
  }
}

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
      jobType: 'Refinish Plus Install',
      squareFeet: 0,
      floorType: '',
      description: '',
      notes: '',
    },
    lineItems: [],
    areas: [],
    areaHourlyRate: 100,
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

describe('hasMixedInstallRefinishRooms', () => {
  it('requires both exclusive Install and Refinish rooms', () => {
    expect(
      hasMixedInstallRefinishRooms(
        makeEstimate({
          areas: [
            makeArea({ id: 'a', jobType: 'Install', name: 'Kitchen' }),
            makeArea({ id: 'b', jobType: 'Refinish', name: 'Hall' }),
          ],
        }),
      ),
    ).toBe(true)

    expect(
      hasMixedInstallRefinishRooms(
        makeEstimate({
          areas: [
            makeArea({ id: 'a', jobType: 'Install' }),
            makeArea({ id: 'b', jobType: 'Install' }),
          ],
        }),
      ),
    ).toBe(false)

    // Compound job type on rooms does not count as either exclusive side.
    expect(
      hasMixedInstallRefinishRooms(
        makeEstimate({
          areas: [
            makeArea({ id: 'a', jobType: 'Refinish Plus Install' }),
            makeArea({ id: 'b', jobType: 'Refinish Plus Install' }),
          ],
        }),
      ),
    ).toBe(false)
  })
})

describe('resolveRoomScenarioTotals', () => {
  it('prices Install alone, Refinish alone, and Combined from room types', () => {
    const estimate = makeEstimate({
      areas: [
        makeArea({
          id: 'kitchen',
          name: 'Kitchen',
          jobType: 'Install',
          length: 10,
          width: 10,
        }), // 100
        makeArea({
          id: 'hall',
          name: 'Hall',
          jobType: 'Refinish',
          length: 10,
          width: 5,
        }), // 50
      ],
      lineItems: [
        makeItem({
          id: 'shared',
          category: 'vacuum',
          hours: 2,
          hourlyRate: 100,
        }),
        makeItem({
          id: 'install',
          category: 'install',
          hours: 5,
          hourlyRate: 100,
        }),
        makeItem({
          id: 'sand',
          category: 'fine bm',
          hours: 0,
          hoursPer1000SqFt: 10, // 1 hr per 100 sq ft
          autoHours: true,
          hourlyRate: 100,
        }),
      ],
    })

    const scenarios = resolveRoomScenarioTotals(estimate)
    expect(scenarios.showScenarioPricing).toBe(true)
    // Kitchen 100 sq ft → 1 hr sand; Hall 50 → 0.5 hr sand
    // Install alone: vacuum 200 + install 500 + sand 100 = 800
    expect(scenarios.installAloneTotal).toBe(800)
    // Refinish alone: vacuum 200 + sand 50 = 250
    expect(scenarios.refinishAloneTotal).toBe(250)
    // Combined: vacuum 200 + install 500 + sand 150 = 850
    expect(scenarios.combinedTotal).toBe(850)
    expect(scenarios.scenarios.map((s) => s.id)).toEqual([
      'install',
      'refinish',
      'combined',
    ])
    expect(scenarios.scenarios[0].includes).toContain('Kitchen')
    expect(scenarios.scenarios[1].includes).toContain('Hall')
  })

  it('does not show options for install-only jobs', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({ id: 'a', jobType: 'Install', length: 10, width: 10 }),
      ],
      lineItems: [
        makeItem({ id: '1', category: 'install', hours: 5, hourlyRate: 100 }),
      ],
    })
    expect(resolveRoomScenarioTotals(estimate).showScenarioPricing).toBe(false)
  })

  it('keeps stair millwork out of Install/Refinish alone options', () => {
    const estimate = makeEstimate({
      areas: [
        makeArea({
          id: 'kitchen',
          name: 'Kitchen',
          jobType: 'Install',
          length: 10,
          width: 10,
        }),
        makeArea({
          id: 'hall',
          name: 'Hall',
          jobType: 'Refinish',
          length: 10,
          width: 5,
        }),
        makeArea({
          id: 'stair',
          name: 'Staircase',
          type: 'staircase',
          jobType: 'Stairs',
          length: 10,
          width: 3,
          steps: 12,
          landings: 0,
        }),
      ],
      lineItems: [
        makeItem({
          id: 'install',
          category: 'install',
          hours: 5,
          hourlyRate: 100,
        }),
        makeItem({
          id: 'rise',
          category: 'stair rise',
          hours: 0,
          hoursPerStair: 1,
          autoStairHours: true,
          hourlyRate: 100,
        }),
      ],
      materials: [
        {
          id: 'tread',
          materialId: 'mat_tread',
          name: 'Tread',
          category: 'lumber',
          unit: 'ea',
          unitPrice: 50,
          coverageSqFt: 0,
          coats: 1,
          quantity: 12,
          autoQuantity: false,
          widthIn: 0,
          supplier: '',
          stairAuto: true,
          lumberPart: 'tread',
        },
      ],
    })

    const scenarios = resolveRoomScenarioTotals(estimate)
    // Alone options: no stair millwork ($600) and no stair-rise labor
    expect(scenarios.installAloneTotal).toBe(500)
    expect(scenarios.refinishAloneTotal).toBe(0)
    // Combined: install 500 + rise 12*1*100=1200 + treads 12*50=600 = 2300
    expect(scenarios.combinedTotal).toBe(2300)
    expect(scenarios.scenarios[2].includes).toContain('Staircase')
  })
})
