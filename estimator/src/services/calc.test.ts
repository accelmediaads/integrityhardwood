import { describe, expect, it } from 'vitest'
import {
  areaFloorSqFt,
  areaHours,
  computeTotals,
  deriveAreaRatesFromWorksheet,
  lineItemHours,
  lineItemLabor,
  lineItemTotal,
  materialLineCost,
  materialQuantity,
  roundMoney,
} from './calc'
import { createDefaultBid } from './bidLines'
import { syncWorksheetAutoFields } from './estimateFactory'
import { buildDefaultSettings } from '../data/defaultSettings'
import type {
  Area,
  Estimate,
  LineItem,
  MaterialLine,
} from '../types/estimate'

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
    hourlyRate: 0,
    materials: 0,
    materialsPerSqFt: 0,
    autoMaterials: false,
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
    job: { jobType: '', squareFeet: 0, floorType: '', description: '', notes: '' },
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

function makeMaterial(partial: Partial<MaterialLine>): MaterialLine {
  return {
    id: 'm',
    materialId: 'def',
    name: 'Material',
    category: 'finish',
    unit: 'gallon',
    unitPrice: 0,
    coverageSqFt: 0,
    coats: 1,
    widthIn: 0,
    supplier: '',
    autoQuantity: true,
    quantity: 0,
    ...partial,
  }
}

function makeArea(partial: Partial<Area>): Area {
  return {
    id: 'a',
    type: 'room',
    name: 'Room',
    jobType: '',
    complexity: 0,
    length: 0,
    width: 0,
    steps: 0,
    landings: 0,
    ...partial,
  }
}

describe('roundMoney', () => {
  it('rounds to cents without float drift', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
    expect(roundMoney(1.005)).toBe(1.01)
  })
})

describe('line item math', () => {
  it('labor = hours * rate', () => {
    expect(lineItemLabor(makeItem({ hours: 1.5, hourlyRate: 75 }))).toBe(112.5)
  })

  it('auto stair hours = hoursPerStair × stair rises', () => {
    expect(
      lineItemHours(
        makeItem({
          autoStairHours: true,
          hoursPerStair: 0.25,
          hours: 99,
        }),
        0,
        12,
      ),
    ).toBe(3)
  })

  it('auto hours = hoursPer1000SqFt * job sq ft / 1000', () => {
    const item = makeItem({
      hours: 999,
      autoHours: true,
      hoursPer1000SqFt: 30,
      hourlyRate: 100,
    })
    // 30 * 2000 / 1000 = 60 hrs; * 100 = 6000 labor
    expect(lineItemHours(item, 2000)).toBe(60)
    expect(lineItemLabor(item, 2000)).toBe(6000)
  })

  it('auto hours with no per-1k rate keeps flat hours instead of zeroing', () => {
    const item = makeItem({
      hours: 1.5,
      autoHours: true,
      hoursPer1000SqFt: 0,
    })
    expect(lineItemHours(item, 2000)).toBe(1.5)
  })

  it('total = labor + materials', () => {
    expect(
      lineItemTotal(makeItem({ hours: 2, hourlyRate: 75, materials: 40 })),
    ).toBe(190)
  })

  it('auto materials = materialsPerSqFt * job sq ft', () => {
    const item = makeItem({
      hours: 1,
      hourlyRate: 100,
      autoMaterials: true,
      materialsPerSqFt: 1.5,
      materials: 999, // ignored when auto
    })
    // 1.5 * 500 = 750 materials; + 100 labor = 850
    expect(lineItemTotal(item, 500)).toBe(850)
  })
})

describe('worksheet auto hours in totals', () => {
  it('sizes worksheet hours from job square footage', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({ autoHours: true, hoursPer1000SqFt: 10, hourlyRate: 100 }),
        makeItem({ hours: 2, hourlyRate: 50 }),
      ],
      job: { jobType: '', squareFeet: 1500, floorType: '', description: '', notes: '' },
    })
    const totals = computeTotals(estimate)
    // auto line: 10 * 1500 / 1000 = 15 hrs * 100 = 1500; manual: 2 * 50 = 100
    expect(totals.worksheetHours).toBe(17)
    expect(totals.worksheetLaborTotal).toBe(1600)
    expect(totals.laborTotal).toBe(1600)
  })
})

describe('worksheet auto materials in totals', () => {
  it('sizes worksheet materials from job square footage', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({ hours: 2, hourlyRate: 100, autoMaterials: true, materialsPerSqFt: 2 }),
        makeItem({ hours: 0, hourlyRate: 0, materials: 30 }),
      ],
      job: { jobType: '', squareFeet: 400, floorType: '', description: '', notes: '' },
    })
    const totals = computeTotals(estimate)
    // auto line: 2 * 400 = 800; manual line: 30 => 830 materials
    expect(totals.worksheetMaterialsTotal).toBe(830)
    expect(totals.materialsTotal).toBe(830)
    // labor: 2 * 100 = 200
    expect(totals.laborTotal).toBe(200)
    expect(totals.subtotal).toBe(1030)
  })
})

describe('computeTotals', () => {
  it('sums labor, materials and hours', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({ hours: 1.5, hourlyRate: 75, materials: 10 }),
        makeItem({ hours: 2, hourlyRate: 75, materials: 0 }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.laborHours).toBe(3.5)
    expect(totals.laborTotal).toBe(262.5)
    expect(totals.materialsTotal).toBe(10)
    expect(totals.subtotal).toBe(272.5)
    expect(totals.grandTotal).toBe(272.5)
  })

  it('ignores markup and trip fee; taxes materials only', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({ hours: 10, hourlyRate: 100, materials: 200 }),
      ],
      tripFee: 50,
      markupRate: 10,
      taxRate: 5,
    })
    const totals = computeTotals(estimate)
    // labor 1000 + materials 200 (trip/markup ignored)
    expect(totals.subtotal).toBe(1200)
    expect(totals.markupAmount).toBe(0)
    expect(totals.tripFee).toBe(0)
    expect(totals.taxable).toBe(1200)
    expect(totals.materialsTotal).toBe(200)
    expect(totals.taxAmount).toBe(10)
    expect(totals.grandTotal).toBe(1210)
  })

  it('charges no tax when there are no materials', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 10, hourlyRate: 100 })],
      tripFee: 50,
      markupRate: 10,
      taxRate: 5,
    })
    const totals = computeTotals(estimate)
    expect(totals.materialsTotal).toBe(0)
    expect(totals.taxAmount).toBe(0)
    expect(totals.grandTotal).toBe(1000)
  })

  it('adds job complexity percent to total labor hours and cost', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 10, hourlyRate: 100 })],
      weaves: 2,
      hoursPerWeave: 2.5,
      areaHourlyRate: 100,
      complexity: 20,
    })
    const totals = computeTotals(estimate)
    // worksheet 10 hrs + weaves 5 hrs = 15; +20% = 3 complexity hrs
    expect(totals.worksheetHours).toBe(10)
    expect(totals.weaveHours).toBe(5)
    expect(totals.areaComplexityHours).toBe(0)
    expect(totals.complexityHours).toBe(3)
    expect(totals.laborHours).toBe(18)
    expect(totals.complexityLaborTotal).toBe(300)
    expect(totals.laborTotal).toBe(1800)
    expect(totals.grandTotal).toBe(1800)
  })

  it('adds per-area complexity onto labor for that room or patch', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Refinish',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({
          id: 'living',
          type: 'room',
          name: 'Living',
          jobType: 'Refinish',
          length: 10,
          width: 10,
          complexity: 0,
        }),
        makeArea({
          id: 'patch',
          type: 'room',
          name: 'Patch',
          jobType: 'Patch',
          parentId: 'living',
          length: 4,
          width: 5,
          complexity: 50,
        }),
      ],
      lineItems: [
        makeItem({
          id: 'patch',
          category: 'Patch Install',
          hours: 4,
          hourlyRate: 100,
        }),
        makeItem({
          id: 'sand',
          category: 'Big Machine Rough Sand',
          hours: 10,
          hourlyRate: 100,
        }),
      ],
      areaHourlyRate: 100,
    })
    const totals = computeTotals(estimate)
    // Patch gets 4 hrs base → +50% = 2 extra hrs; sand stays on living
    expect(totals.worksheetHours).toBe(14)
    expect(totals.areaComplexityHours).toBe(2)
    expect(totals.areaComplexityLaborTotal).toBe(200)
    expect(totals.laborHours).toBe(16)
    expect(totals.laborTotal).toBe(1600)
  })

  it('raises total to the minimum charge when below it', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 1, hourlyRate: 75 })],
      minimumCharge: 200,
    })
    const totals = computeTotals(estimate)
    expect(totals.computedTotal).toBe(75)
    expect(totals.minimumAdjustment).toBe(125)
    expect(totals.grandTotal).toBe(200)
  })

  it('does not apply minimum when total already exceeds it', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 10, hourlyRate: 75 })],
      minimumCharge: 200,
    })
    const totals = computeTotals(estimate)
    expect(totals.minimumAdjustment).toBe(0)
    expect(totals.grandTotal).toBe(750)
  })
})

describe('deriveAreaRatesFromWorksheet', () => {
  const fallback = { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 }

  it('sums auto-hour worksheet lines into hrs / 100 sq ft', () => {
    const rates = deriveAreaRatesFromWorksheet(
      [
        makeItem({ autoHours: true, hoursPer1000SqFt: 10 }),
        makeItem({ autoHours: true, hoursPer1000SqFt: 20 }),
        makeItem({ hoursPer1000SqFt: 99 }),
      ],
      fallback,
    )
    expect(rates.hoursPer100SqFt).toBe(3)
    expect(rates.hoursPerStair).toBe(0.25)
  })

  it('falls back when no auto-hour lines are set', () => {
    expect(deriveAreaRatesFromWorksheet([makeItem({})], fallback)).toEqual(
      fallback,
    )
  })
})

describe('unified labor', () => {
  it('area labor mirrors worksheet labor', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({ autoHours: true, hoursPer1000SqFt: 30, hourlyRate: 100 }),
        makeItem({ hours: 2, hourlyRate: 50 }),
      ],
      areaHourlyRate: 100,
      areas: [makeArea({ length: 10, width: 10 })],
    })
    const totals = computeTotals(estimate)
    // auto: 30 * 100 / 1000 = 3 hrs * 100 = 300; flat: 2 * 50 = 100
    expect(totals.worksheetHours).toBe(5)
    expect(totals.worksheetLaborTotal).toBe(400)
    expect(totals.areaLaborHours).toBe(totals.worksheetHours)
    expect(totals.areaLaborTotal).toBe(totals.worksheetLaborTotal)
    expect(totals.laborTotal).toBe(400)
  })
})

describe('syncWorksheetAutoFields', () => {
  it('writes computed hours and materials onto auto lines', () => {
    const items = [
      makeItem({
        autoHours: true,
        hoursPer1000SqFt: 10,
        hours: 0,
        autoMaterials: true,
        materialsPerSqFt: 2,
        materials: 0,
      }),
      makeItem({ hours: 3, materials: 50 }),
    ]
    const synced = syncWorksheetAutoFields(items, 2000)
    expect(synced[0].hours).toBe(20)
    expect(synced[0].materials).toBe(4000)
    expect(synced[1].hours).toBe(3)
    expect(synced[1].materials).toBe(50)
  })

  it('keeps manual stair hours instead of re-enabling auto stair math', () => {
    const items = [
      makeItem({
        category: 'stair rise',
        hours: 6,
        hoursPerStair: 0.25,
        autoStairHours: false,
        autoHours: false,
      }),
    ]
    const synced = syncWorksheetAutoFields(items, 0, 24)
    expect(synced[0].autoStairHours).toBe(false)
    expect(synced[0].hours).toBe(6)
  })

  it('converts stair lines still on sq-ft auto to stair-rise auto', () => {
    const items = [
      makeItem({
        category: 'stair rise',
        autoHours: true,
        autoStairHours: false,
        hoursPer1000SqFt: 10,
        hoursPerStair: 0.5,
        hours: 0,
      }),
    ]
    const synced = syncWorksheetAutoFields(items, 2000, 12, [], '', 0.25)
    expect(synced[0].autoStairHours).toBe(true)
    expect(synced[0].autoHours).toBe(false)
    expect(synced[0].hours).toBe(6)
  })
})

describe('areas', () => {
  const rates = { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 }

  it('computes floor sq ft as length x width', () => {
    expect(areaFloorSqFt(makeArea({ length: 12, width: 10 }))).toBe(120)
  })

  it('staircases use run + landing dimensions for surface sq ft', () => {
    expect(
      areaFloorSqFt(
        makeArea({
          type: 'staircase',
          length: 10,
          width: 3,
          steps: 14,
          landings: 1,
          landingLength: 4,
          landingWidth: 3,
        }),
      ),
    ).toBe(42) // 10*3 + 1*4*3
  })

  it('applies the complexity percentage to area hours', () => {
    const area = makeArea({ length: 10, width: 10, complexity: 50 })
    // 100 sqft at 3 hrs/100sqft = 3 base hours, +50% = 4.5
    expect(areaHours(area, rates)).toBe(4.5)
  })

  it('staircase hours use steps and landings', () => {
    const area = makeArea({ type: 'staircase', steps: 12, landings: 1 })
    // 12*0.25 + 1*0.5 = 3.5
    expect(areaHours(area, rates)).toBe(3.5)
  })

  it('includes stair surface in job sq ft for finish materials', () => {
    const estimate = makeEstimate({
      areas: [
        makeArea({ id: 'room', length: 10, width: 10 }), // 100
        makeArea({
          id: 'stair',
          type: 'staircase',
          jobType: 'Stairs',
          length: 10,
          width: 3,
          steps: 12,
          landings: 1,
          landingLength: 3,
          landingWidth: 3,
        }), // 30 + 9 = 39
      ],
      wasteFactor: 0,
      materials: [
        makeMaterial({
          category: 'finish',
          coverageSqFt: 100,
          coats: 1,
          unitPrice: 10,
          autoQuantity: true,
        }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.jobSquareFeet).toBe(139)
    // ceil(139/100) = 2 units
    expect(totals.catalogMaterialsTotal).toBe(20)
  })

  it('excludes staircase surface from flooring lumber install sq ft', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({
          id: 'room',
          jobType: 'Install',
          length: 10,
          width: 10,
        }), // 100
        makeArea({
          id: 'stair',
          type: 'staircase',
          jobType: 'Install', // even if mistyped Install
          length: 10,
          width: 3,
          steps: 12,
          landings: 1,
          landingLength: 3,
          landingWidth: 3,
        }), // 39 surface — millwork, not flooring lumber
      ],
      wasteFactor: 0,
      materials: [
        makeMaterial({
          category: 'lumber',
          coverageSqFt: 100,
          coats: 1,
          unitPrice: 5,
          autoQuantity: true,
        }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.installSquareFeet).toBe(100)
    // ceil(100/100) = 1 unit — not sized from 139
    expect(totals.catalogMaterialsTotal).toBe(5)
  })

  it('rounds up coverage-based quantity using coats and waste', () => {
    // 450 sqft, 3 coats, +10% waste, 450 coverage => ceil(450*3*1.1/450) = ceil(3.3) = 4
    const line = makeMaterial({ coverageSqFt: 450, coats: 3 })
    expect(materialQuantity(line, 450, 10)).toBe(4)
  })

  it('uses manual quantity when autoQuantity is off', () => {
    const line = makeMaterial({ autoQuantity: false, quantity: 7, coverageSqFt: 450 })
    expect(materialQuantity(line, 1000, 10)).toBe(7)
  })

  it('allows manual quantity of zero', () => {
    const line = makeMaterial({ autoQuantity: false, quantity: 0, coverageSqFt: 0 })
    expect(materialQuantity(line, 1000, 10)).toBe(0)
    expect(materialLineCost(line, 1000, 10)).toBe(0)
  })

  it('material cost = quantity x unit price', () => {
    const line = makeMaterial({ coverageSqFt: 500, coats: 1, unitPrice: 65 })
    // 500 sqft, 0 waste => ceil(500/500)=1 => $65
    expect(materialLineCost(line, 500, 0)).toBe(65)
  })

  it('folds catalog materials into materials total', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 1, hourlyRate: 100, materials: 20 })],
      wasteFactor: 0,
      materials: [
        makeMaterial({ coverageSqFt: 500, coats: 2, unitPrice: 65 }),
      ],
      job: { jobType: '', squareFeet: 500, floorType: '', description: '', notes: '' },
    })
    const totals = computeTotals(estimate)
    // materials: ceil(500*2/500)=2 units * 65 = 130
    expect(totals.jobSquareFeet).toBe(500)
    expect(totals.worksheetMaterialsTotal).toBe(20)
    expect(totals.catalogMaterialsTotal).toBe(130)
    expect(totals.materialsTotal).toBe(150)
    // labor 100 + materials 150 = subtotal 250
    expect(totals.subtotal).toBe(250)
  })

  it('counts worksheet labor once when areas are present', () => {
    const estimate = makeEstimate({
      lineItems: [makeItem({ hours: 2, hourlyRate: 100 })],
      areaHourlyRate: 100,
      areaRates: rates,
      areas: [makeArea({ length: 10, width: 10 })],
    })
    const totals = computeTotals(estimate)
    expect(totals.worksheetLaborTotal).toBe(200)
    expect(totals.areaLaborTotal).toBe(200)
    expect(totals.laborHours).toBe(2)
    expect(totals.laborTotal).toBe(200)
    expect(totals.areaSquareFeet).toBe(100)
    expect(totals.grandTotal).toBe(200)
  })

  it('adds weave labor (weaves x hoursPerWeave x rate) to the total', () => {
    const estimate = makeEstimate({
      areaHourlyRate: 100,
      weaves: 3,
      hoursPerWeave: 2,
    })
    const totals = computeTotals(estimate)
    expect(totals.weaveHours).toBe(6)
    expect(totals.weaveLaborTotal).toBe(600)
    expect(totals.laborHours).toBe(6)
    expect(totals.laborTotal).toBe(600)
    expect(totals.grandTotal).toBe(600)
  })

  it('sizes lumber from install-only sq ft, excluding refinished rooms', () => {
    const estimate = makeEstimate({
      wasteFactor: 0,
      areas: [
        makeArea({ name: 'Kitchen', jobType: 'Refinish', length: 10, width: 10 }),
        makeArea({ name: 'Hallway', jobType: 'Install', length: 10, width: 20 }),
      ],
      materials: [
        // finish covers the whole 300 sq ft; lumber only the 200 install sq ft
        makeMaterial({ category: 'finish', coverageSqFt: 300, coats: 1, unitPrice: 50 }),
        makeMaterial({ category: 'lumber', coverageSqFt: 100, coats: 1, unitPrice: 40 }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.areaSquareFeet).toBe(300)
    expect(totals.installSquareFeet).toBe(200)
    // finish: ceil(300/300)=1 * 50 = 50 ; lumber: ceil(200/100)=2 * 40 = 80
    expect(totals.catalogMaterialsTotal).toBe(130)
  })

  it('sizes patch lumber without adding patch sq ft to refinish finishes', () => {
    const estimate = makeEstimate({
      wasteFactor: 0,
      job: {
        jobType: 'Refinish',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({ name: 'Living', jobType: 'Refinish', length: 20, width: 25 }), // 500
        makeArea({ name: 'Repair', jobType: 'Patch', length: 4, width: 5 }), // 20
      ],
      materials: [
        makeMaterial({
          category: 'finish',
          coverageSqFt: 500,
          coats: 1,
          unitPrice: 50,
        }),
        makeMaterial({
          category: 'lumber',
          coverageSqFt: 20,
          coats: 1,
          unitPrice: 40,
        }),
        makeMaterial({
          category: 'adhesive',
          coverageSqFt: 20,
          coats: 1,
          unitPrice: 10,
        }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.areaSquareFeet).toBe(520)
    expect(totals.jobSquareFeet).toBe(500)
    expect(totals.installSquareFeet).toBe(0)
    expect(totals.patchSquareFeet).toBe(20)
    // finish from 500: 1 * 50; lumber from 20: 1 * 40; adhesive from 20: 1 * 10
    expect(totals.catalogMaterialsTotal).toBe(100)
  })

  it('sizes nested room patches for lumber without adding to floor or finish sq ft', () => {
    const living = makeArea({
      id: 'living',
      name: 'Living',
      jobType: 'Refinish',
      length: 10,
      width: 10,
    }) // 100
    const patch = makeArea({
      id: 'patch',
      name: 'Patch',
      jobType: 'Patch',
      parentId: 'living',
      length: 4,
      width: 5,
    }) // 20
    const estimate = makeEstimate({
      wasteFactor: 0,
      job: {
        jobType: 'Refinish',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [living, patch],
      materials: [
        makeMaterial({
          category: 'finish',
          coverageSqFt: 100,
          coats: 1,
          unitPrice: 50,
        }),
        makeMaterial({
          category: 'lumber',
          coverageSqFt: 20,
          coats: 1,
          unitPrice: 40,
        }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.areaSquareFeet).toBe(100)
    expect(totals.jobSquareFeet).toBe(100)
    expect(totals.installSquareFeet).toBe(0)
    expect(totals.patchSquareFeet).toBe(20)
    // finish from 100: 1*50; lumber from 20: 1*40
    expect(totals.catalogMaterialsTotal).toBe(90)
  })

  it('drops lumber entirely on a whole-job refinish', () => {
    const estimate = makeEstimate({
      wasteFactor: 0,
      job: { jobType: 'Refinish', squareFeet: 500, floorType: '', description: '', notes: '' },
      materials: [
        makeMaterial({ category: 'lumber', coverageSqFt: 100, coats: 1, unitPrice: 40 }),
      ],
    })
    const totals = computeTotals(estimate)
    expect(totals.installSquareFeet).toBe(0)
    expect(totals.catalogMaterialsTotal).toBe(0)
  })
})
