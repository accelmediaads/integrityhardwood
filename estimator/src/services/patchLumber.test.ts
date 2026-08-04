import { describe, expect, it } from 'vitest'
import type { Area, Estimate, MaterialLine } from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { computeTotals } from './calc'
import { materialLinesForDef } from './estimateFactory'
import { lumberMaterialId } from './lumber'
import {
  patchLumberNeedsSync,
  resolveJobFlooringMaterialId,
  syncPatchLumberMaterials,
  syncPatchLumberSelections,
} from './patchLumber'

function area(partial: Partial<Area> & Pick<Area, 'id'>): Area {
  return {
    type: 'room',
    name: 'Room',
    jobType: '',
    complexity: 0,
    length: 10,
    width: 10,
    steps: 0,
    landings: 0,
    ...partial,
  }
}

function lumberDef(id: string, widthIn = 3.25): MaterialDef {
  return {
    id,
    name: 'Red Oak Select 3.25"',
    category: 'lumber',
    unit: 'sq ft',
    unitPrice: 4,
    coverageSqFt: 20,
    coats: 1,
    widthIn,
    supplier: 'Test',
    species: 'Red Oak',
    grade: 'Select',
    autoApply: false,
    favorite: false,
    adhesiveId: 'adh-1',
  }
}

function settingsWithLumber(def: MaterialDef): Settings {
  return {
    defaultHourlyRate: 75,
    hoursPerStair: 0.25,
    adhesiveWidthThresholdIn: 3,
    materialCatalog: [
      def,
      {
        id: 'adh-1',
        name: 'Adhesive',
        category: 'adhesive',
        unit: 'gal',
        unitPrice: 10,
        coverageSqFt: 20,
        coats: 1,
        widthIn: 0,
        supplier: 'Test',
        autoApply: false,
        favorite: false,
      },
    ],
    categories: [],
    jobTypes: ['Refinish'],
    jobTypeProfiles: [],
    bidLines: [],
    bidTerms: '',
  } as unknown as Settings
}

describe('syncPatchLumberMaterials', () => {
  it('adds patch-scoped lumber and adhesive when a patch has lumberMaterialId', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const def = lumberDef(oakId, 3.25)
    const settings = settingsWithLumber(def)
    const patch = area({
      id: 'patch',
      parentId: 'living',
      jobType: 'Patch',
      length: 4,
      width: 5,
      lumberMaterialId: oakId,
    })
    const next = syncPatchLumberMaterials([], [patch], settings, 'Refinish')
    expect(next).toHaveLength(2)
    const lumber = next.find((l) => l.category === 'lumber')
    const adhesive = next.find((l) => l.category === 'adhesive')
    expect(lumber?.patchAuto).toBe(true)
    expect(lumber?.areaId).toBe('patch')
    expect(adhesive?.patchAuto).toBe(true)
    expect(adhesive?.areaId).toBe('patch')
  })

  it('removes patch-auto lines when lumber is cleared', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const def = lumberDef(oakId)
    const settings = settingsWithLumber(def)
    const patch = area({
      id: 'patch',
      parentId: 'living',
      length: 4,
      width: 5,
      lumberMaterialId: '',
    })
    const existing = materialLinesForDef(def, settings, {
      areaId: 'patch',
      patchAuto: true,
    })
    const next = syncPatchLumberMaterials(existing, [patch], settings, 'Refinish')
    expect(next).toHaveLength(0)
  })
  it('inherits job flooring when patch lumber is empty', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const def = lumberDef(oakId, 5)
    const settings = settingsWithLumber(def)
    const patch = area({
      id: 'patch',
      parentId: 'living',
      jobType: 'Patch',
      length: 4,
      width: 5,
      lumberMaterialId: '',
    })
    const next = syncPatchLumberMaterials(
      [],
      [patch],
      settings,
      'Refinish',
      oakId,
    )
    expect(next.some((l) => l.materialId === oakId && l.patchAuto)).toBe(true)
    expect(next.some((l) => l.category === 'adhesive' && l.patchAuto)).toBe(true)
  })

  it('fills empty patch lumber picks from job flooring', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const patch = area({
      id: 'patch',
      parentId: 'living',
      jobType: 'Patch',
      lumberMaterialId: '',
    })
    const next = syncPatchLumberSelections([patch], oakId, 'Refinish')
    expect(next[0].lumberMaterialId).toBe(oakId)
  })

  it('resolveJobFlooringMaterialId prefers accepted floor option', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const mapleId = lumberMaterialId('Maple', '1st Grade', 3.25)
    const id = resolveJobFlooringMaterialId(
      {
        acceptedFloorOptionId: 'fo1',
        floorOptions: [{ id: 'fo1', materialId: oakId, label: 'Oak' }],
        materials: [
          {
            id: 'm1',
            materialId: mapleId,
            name: 'Maple',
            category: 'lumber',
            unit: 'sq ft',
            unitPrice: 4,
            coverageSqFt: 20,
            coats: 1,
            widthIn: 3.25,
            supplier: '',
            autoQuantity: true,
            quantity: 1,
          },
        ],
      },
      [lumberDef(oakId), lumberDef(mapleId)],
    )
    expect(id).toBe(oakId)
  })
})

describe('patch lumber sizing', () => {
  it('sizes patch lumber from patch sq ft only, not the parent room', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const def = lumberDef(oakId, 3.25)
    const settings = settingsWithLumber(def)
    const living = area({
      id: 'living',
      jobType: 'Refinish',
      length: 10,
      width: 10,
    })
    const patch = area({
      id: 'patch',
      parentId: 'living',
      length: 4,
      width: 5,
      lumberMaterialId: oakId,
    })
    const materials = syncPatchLumberMaterials([], [living, patch], settings, 'Refinish')
    const estimate = {
      wasteFactor: 0,
      taxRate: 0,
      minimumCharge: 0,
      job: { jobType: 'Refinish', squareFeet: 0, floorType: '', description: '', notes: '' },
      areas: [living, patch],
      materials,
      lineItems: [],
      areaHourlyRate: 75,
      areaRates: { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 },
      weaves: 0,
      hoursPerWeave: 0,
      complexity: 0,
    } as unknown as Estimate

    const totals = computeTotals(estimate)
    expect(totals.jobSquareFeet).toBe(100)
    expect(totals.installSquareFeet).toBe(0)
    expect(totals.patchSquareFeet).toBe(20)
    // lumber + adhesive each ceil(20/20)=1 → 4 + 10
    expect(totals.catalogMaterialsTotal).toBe(14)
  })
})

describe('patchLumberNeedsSync', () => {
  it('detects when patch lumber lines are missing', () => {
    const oakId = lumberMaterialId('Red Oak', 'Select', 3.25)
    const def = lumberDef(oakId)
    const settings = settingsWithLumber(def)
    const patch = area({
      id: 'patch',
      parentId: 'living',
      length: 4,
      width: 5,
      lumberMaterialId: oakId,
    })
    const estimate = {
      materials: [] as MaterialLine[],
      areas: [patch],
      job: { jobType: 'Refinish', squareFeet: 0, floorType: '', description: '', notes: '' },
    } as unknown as Estimate
    expect(patchLumberNeedsSync(estimate, settings)).toBe(true)
  })
})
