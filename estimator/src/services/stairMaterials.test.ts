import { describe, expect, it } from 'vitest'
import { buildStairLumberParts } from '../data/defaultMaterials'
import { createDefaultBid } from './bidLines'
import { buildDefaultSettings } from '../data/defaultSettings'
import {
  estimateFlooringSpecies,
  stairPartCountsForArea,
  syncStairMaterials,
  totalStairPartCounts,
} from './stairMaterials'
import type { Area, Estimate, MaterialLine } from '../types/estimate'
import type { MaterialDef } from '../types/settings'

function makeArea(partial: Partial<Area>): Area {
  return {
    id: 'area-1',
    type: 'staircase',
    name: 'Stairs',
    jobType: '',
    complexity: 0,
    length: 0,
    width: 0,
    steps: 12,
    landings: 1,
    ...partial,
  }
}

function makeEstimate(partial: Partial<Estimate>): Estimate {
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
    job: { jobType: 'Install', squareFeet: 0, floorType: '', description: '', notes: '' },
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

function flooringLine(species: string, materialId: string): MaterialLine {
  return {
    id: 'floor-1',
    materialId,
    name: species,
    category: 'lumber',
    unit: 'sqft',
    unitPrice: 5,
    coverageSqFt: 1,
    coats: 1,
    widthIn: 3.25,
    supplier: '',
    autoQuantity: true,
    quantity: 0,
  }
}

describe('stairPartCountsForArea', () => {
  it('matches the 12-step / 1-landing example', () => {
    expect(stairPartCountsForArea(makeArea({ steps: 12, landings: 1 }))).toEqual({
      treads: 10,
      risers: 12,
      bullnoses: 2,
    })
  })

  it('handles a straight run with no landings', () => {
    expect(stairPartCountsForArea(makeArea({ steps: 5, landings: 0 }))).toEqual({
      treads: 4,
      risers: 5,
      bullnoses: 1,
    })
  })
})

describe('totalStairPartCounts', () => {
  it('sums multiple staircases', () => {
    const counts = totalStairPartCounts([
      makeArea({ id: 'a1', steps: 12, landings: 1 }),
      makeArea({ id: 'a2', steps: 5, landings: 0 }),
    ])
    expect(counts).toEqual({
      treads: 10 + 4,
      risers: 12 + 5,
      bullnoses: 2 + 1,
    })
  })
})

describe('syncStairMaterials', () => {
  const catalog: MaterialDef[] = buildStairLumberParts()
  const redOakTreadId =
    catalog.find((m) => m.species === 'Red Oak' && m.lumberPart === 'tread')!.id

  it('adds tread, riser, and bullnose for the job lumber species', () => {
    const estimate = makeEstimate({
      areas: [makeArea({ steps: 12, landings: 1 })],
      materials: [
        flooringLine('Red Oak', 'mat_rustic_select_red_oak_3_25'),
      ],
    })
    const synced = syncStairMaterials(estimate, catalog)
    const stairLines = synced.filter((m) => m.stairAuto)
    expect(stairLines).toHaveLength(3)
    expect(stairLines.every((m) => m.aspectId === 'aspect_staircase')).toBe(true)
    expect(stairLines.find((m) => m.name.includes('Tread'))?.quantity).toBe(10)
    expect(stairLines.find((m) => m.name.includes('Riser'))?.quantity).toBe(12)
    expect(stairLines.find((m) => m.name.includes('Bullnose'))?.quantity).toBe(2)
  })

  it('removes stair lines when no staircases remain', () => {
    const estimate = makeEstimate({
      areas: [],
      materials: [
        {
          id: 'stair-1',
          materialId: redOakTreadId,
          name: 'Red Oak Tread',
          category: 'lumber',
          unit: 'each',
          unitPrice: 25,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 10,
          stairAuto: true,
        },
      ],
    })
    expect(syncStairMaterials(estimate, catalog)).toHaveLength(0)
  })

  it('waits for flooring lumber before adding stair parts', () => {
    const estimate = makeEstimate({
      areas: [makeArea({ steps: 12, landings: 1 })],
      materials: [],
    })
    expect(syncStairMaterials(estimate, catalog)).toHaveLength(0)
  })

  it('uses explicit tread, riser, and bullnose picks without flooring lumber', () => {
    const mapleTread = catalog.find(
      (m) => m.species === 'Maple' && m.lumberPart === 'tread',
    )!
    const mapleRiser = catalog.find(
      (m) => m.species === 'Maple' && m.lumberPart === 'riser',
    )!
    const mapleBullnose = catalog.find(
      (m) => m.species === 'Maple' && m.lumberPart === 'bullnose',
    )!
    const estimate = makeEstimate({
      areas: [makeArea({ steps: 12, landings: 1 })],
      materials: [],
      stairParts: {
        treadMaterialId: mapleTread.id,
        riserMaterialId: mapleRiser.id,
        bullnoseMaterialId: mapleBullnose.id,
      },
    })
    const stairLines = syncStairMaterials(estimate, catalog).filter(
      (m) => m.stairAuto,
    )
    expect(stairLines).toHaveLength(3)
    expect(stairLines.map((m) => m.lumberPart).sort()).toEqual([
      'bullnose',
      'riser',
      'tread',
    ])
    expect(stairLines.every((m) => m.name.startsWith('Maple'))).toBe(true)
  })

  it('preserves line ids when counts change', () => {
    const first = syncStairMaterials(
      makeEstimate({
        areas: [makeArea({ steps: 12, landings: 1 })],
        materials: [flooringLine('Red Oak', 'mat_rustic_select_red_oak_3_25')],
      }),
      catalog,
    )
    const treadId = first.find((m) => m.stairAuto && m.name.includes('Tread'))!.id
    const second = syncStairMaterials(
      makeEstimate({
        areas: [makeArea({ steps: 14, landings: 1 })],
        materials: first,
      }),
      catalog,
    )
    expect(second.find((m) => m.id === treadId)?.quantity).toBe(12)
  })
})

describe('estimateFlooringSpecies', () => {
  it('reads species from flooring lumber, not stair-auto lines', () => {
    const catalog = buildStairLumberParts()
    const estimate = makeEstimate({
      materials: [
        flooringLine('White Oak', 'mat_rustic_select_white_oak_5'),
        {
          id: 'stair',
          materialId: 'mat_stair_red_oak_tread',
          name: 'Red Oak Tread',
          category: 'lumber',
          unit: 'each',
          unitPrice: 0,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 5,
          stairAuto: true,
        },
      ],
    })
    expect(estimateFlooringSpecies(estimate, catalog)).toBe('White Oak')
  })
})
