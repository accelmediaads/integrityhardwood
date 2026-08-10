import { describe, expect, it } from 'vitest'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area, LineItem, MaterialLine } from '../types/estimate'
import { aspectIdForJobType } from './jobAspects'
import {
  laborPoolSqFtForScopedItem,
  resolveMaterialLineQuantity,
  resolveMaterialLineSqFt,
} from './materialPools'

function area(
  partial: Partial<Area> & Pick<Area, 'id' | 'length' | 'width'>,
): Area {
  return {
    type: 'room',
    name: 'Room',
    jobType: '',
    complexity: 0,
    steps: 0,
    landings: 0,
    ...partial,
  }
}

function mat(partial: Partial<MaterialLine> & Pick<MaterialLine, 'id'>): MaterialLine {
  return {
    materialId: 'm1',
    name: 'Paper',
    category: 'abrasive',
    unit: 'each',
    unitPrice: 10,
    coverageSqFt: 300,
    coats: 1,
    widthIn: 0,
    supplier: '',
    autoQuantity: true,
    quantity: 1,
    ...partial,
  }
}

function line(partial: Partial<LineItem> & Pick<LineItem, 'id' | 'category'>): LineItem {
  return {
    description: '',
    bidDescription: '',
    hours: 0,
    hoursPer1000SqFt: 3,
    autoHours: true,
    hoursPerStair: 0,
    autoStairHours: false,
    hourlyRate: 75,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
    ...partial,
  }
}

describe('pooled then ceil material qty', () => {
  const settings = buildDefaultSettings()

  it('sums fractional room need then rounds up once', () => {
    const isf = 'Install, Sand and Finish'
    // One 100 sqft room / 300 coverage = 0.33 → ceil → 1
    const one = [area({ id: 'a', jobType: '', length: 10, width: 10 })]
    // Two rooms: 0.33 + 0.33 = 0.66 → ceil → 1 (not 2)
    const two = [
      ...one,
      area({ id: 'b', jobType: '', length: 10, width: 10 }),
    ]
    const material = mat({
      id: 'drum',
      aspectId: aspectIdForJobType(isf),
      coverageSqFt: 300,
    })
    expect(
      resolveMaterialLineQuantity(material, one, isf, 100, 100, 0, 0),
    ).toBe(1)
    expect(
      resolveMaterialLineQuantity(material, two, isf, 200, 200, 0, 0),
    ).toBe(1)
  })

  it('keeps ISF abrasives on install room sq ft when Clean/Re-Coat is added', () => {
    const isf = 'Install, Sand and Finish'
    const before = [area({ id: 'a', jobType: '', length: 24, width: 10 })]
    const after = [
      ...before,
      area({ id: 'b', jobType: 'Clean/Re-Coat', length: 80, width: 10 }),
    ]
    const material = mat({
      id: 'drum',
      aspectId: aspectIdForJobType(isf),
      coverageSqFt: 300,
    })
    expect(
      resolveMaterialLineQuantity(material, before, isf, 240, 240, 0, 0),
    ).toBe(1)
    expect(
      resolveMaterialLineQuantity(material, after, isf, 1040, 240, 0, 0),
    ).toBe(1)
  })

  it('sums Clean/Re-Coat profile materials per recoat room only', () => {
    const isf = 'Install, Sand and Finish'
    const areas = [
      area({ id: 'a', jobType: '', length: 24, width: 10 }),
      area({ id: 'b', jobType: 'Clean/Re-Coat', length: 80, width: 10 }),
    ]
    const withClean = {
      ...settings,
      jobTypes: [...settings.jobTypes, 'Clean/Re-Coat'],
      jobTypeProfiles: [
        ...settings.jobTypeProfiles,
        {
          jobType: 'Clean/Re-Coat',
          categoryIds: [],
          materialIds: ['mat_screen'],
        },
      ],
      materialCatalog: [
        ...settings.materialCatalog,
        {
          id: 'mat_screen',
          name: 'Buffer Screen',
          category: 'abrasive' as const,
          unit: 'each',
          unitPrice: 5,
          coverageSqFt: 400,
          coats: 1,
          widthIn: 0,
          adhesiveId: '',
          supplier: '',
          autoApply: false,
          favorite: false,
        },
      ],
    }
    const material = mat({
      id: 'screen',
      materialId: 'mat_screen',
      coverageSqFt: 400,
      aspectId: aspectIdForJobType('Clean/Re-Coat'),
    })
    expect(
      resolveMaterialLineQuantity(
        material,
        areas,
        isf,
        1040,
        240,
        0,
        10,
        withClean,
      ),
    ).toBe(3)
    expect(
      resolveMaterialLineSqFt(material, areas, isf, 1040, 240, 0, withClean),
    ).toBe(800)
  })
})

describe('worksheet sanding scoped to ISF', () => {
  const settings = buildDefaultSettings()

  it('sizes ISF-tagged sanding from install room only', () => {
    const isf = 'Install, Sand and Finish'
    const areas = [
      area({ id: 'a', jobType: '', length: 24, width: 10 }),
      area({ id: 'b', jobType: 'Clean/Re-Coat', length: 80, width: 10 }),
    ]
    const sand = line({
      id: 'bm',
      category: 'Big Machine Rough Sand (50 grit)',
      aspectId: aspectIdForJobType(isf),
    })
    expect(laborPoolSqFtForScopedItem(sand, areas, isf, 1040, settings)).toBe(
      240,
    )
  })

  it('excludes pure recoat rooms from blank-aspect sanding fallback', () => {
    const isf = 'Install, Sand and Finish'
    const areas = [
      area({ id: 'a', jobType: '', length: 24, width: 10 }),
      area({ id: 'b', jobType: 'Clean/Re-Coat', length: 80, width: 10 }),
    ]
    const sand = line({
      id: 'bm',
      category: 'Big Machine Rough Sand (50 grit)',
    })
    expect(laborPoolSqFtForScopedItem(sand, areas, isf, 1040, settings)).toBe(
      240,
    )
  })
})
