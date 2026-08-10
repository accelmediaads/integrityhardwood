import { describe, expect, it } from 'vitest'
import { createDefaultBid } from './bidLines'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area, Estimate, LineItem } from '../types/estimate'
import {
  buildDefaultJobAspects,
  createJobAspect,
  createJobAspectGroup,
  defaultAspectIdForCategory,
  defaultAspectIdForMaterial,
  DEMO_ASPECT_ID,
  ensureJobAspects,
  hasAspectPricing,
  hasScenarioPricing,
  INSTALL_ASPECT_ID,
  normalizeJobAspect,
  resolveAspectTotals,
  resolveScenarioTotals,
  STAIRCASE_ASPECT_ID,
  syncStaircaseAspect,
} from './jobAspects'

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
    aspectId: INSTALL_ASPECT_ID,
    ...partial,
  }
}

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
    job: { jobType: '', squareFeet: 0, floorType: '', description: '', notes: '' },
    lineItems: [],
    areas: [],
    areaHourlyRate: 75,
    areaRates: { hoursPer100SqFt: 3, hoursPerStair: 0.25, hoursPerLanding: 0.5 },
    materials: [],
    stairParts: { treadMaterialId: '', riserMaterialId: '', bullnoseMaterialId: '' },
    floorOptions: [],
    jobAspects: buildDefaultJobAspects(),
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

describe('defaultAspectIdForCategory', () => {
  it('maps carpet demo and baseboard to demolition', () => {
    expect(defaultAspectIdForCategory('Carpet Demo')).toBe(DEMO_ASPECT_ID)
    expect(defaultAspectIdForCategory('Baseboard R&R')).toBe(DEMO_ASPECT_ID)
  })

  it('leaves install and sanding blank (all profiles)', () => {
    expect(defaultAspectIdForCategory('Install')).toBe('')
    expect(defaultAspectIdForCategory('Fine BM')).toBe('')
  })

  it('leaves stair rise blank until a staircase area exists', () => {
    expect(defaultAspectIdForCategory('stair rise')).toBe('')
    expect(defaultAspectIdForCategory('Stair per Rise')).toBe('')
  })
})

describe('defaultAspectIdForMaterial', () => {
  it('leaves materials blank so they spread across all profiles', () => {
    expect(defaultAspectIdForMaterial('lumber')).toBe('')
    expect(defaultAspectIdForMaterial('finish')).toBe('')
  })
})

describe('normalizeJobAspect / createJobAspect', () => {
  it('migrates legacy description into includes when includes is missing', () => {
    const aspect = normalizeJobAspect({
      id: 'a1',
      label: 'Prep',
      description: 'Dust containment',
      includes: undefined as unknown as string[],
      optional: true,
      included: true,
      sortOrder: 2,
    })
    expect(aspect.includes).toEqual(['Dust containment'])
  })

  it('preserves empty draft include rows while editing', () => {
    const aspect = normalizeJobAspect({
      id: 'a1',
      label: 'Prep',
      description: '',
      includes: ['Sanding', ''],
      optional: false,
      included: true,
      sortOrder: 0,
    })
    expect(aspect.includes).toEqual(['Sanding', ''])
  })

  it('allows blank labels', () => {
    const aspect = normalizeJobAspect({
      id: 'a1',
      label: '',
      description: '',
      includes: [],
      optional: true,
      included: true,
      sortOrder: 0,
    })
    expect(aspect.label).toBe('')
  })

  it('creates a custom aspect after existing ones', () => {
    const existing = buildDefaultJobAspects()
    const next = createJobAspect({ label: 'Stair work' }, existing)
    expect(next.label).toBe('Stair work')
    expect(next.optional).toBe(true)
    expect(next.sortOrder).toBeGreaterThan(
      Math.max(...existing.map((a) => a.sortOrder)),
    )
    expect(next.id).toMatch(/^aspect_/)
  })

  it('ensureJobAspects preserves custom aspects without re-injecting defaults', () => {
    const custom = [
      createJobAspect({
        id: 'aspect_custom',
        label: 'Only custom',
        includes: ['One thing'],
        optional: false,
        sortOrder: 0,
      }),
    ]
    const ensured = ensureJobAspects(custom)
    expect(ensured).toHaveLength(1)
    expect(ensured[0].id).toBe('aspect_custom')
    expect(ensured[0].includes).toEqual(['One thing'])
  })

  it('ensureJobAspects preserves an explicit empty list', () => {
    expect(ensureJobAspects([])).toEqual([])
  })

  it('buildDefaultJobAspects is Demolition + Install & finish', () => {
    const ids = buildDefaultJobAspects().map((a) => a.id)
    expect(ids).toEqual([DEMO_ASPECT_ID, INSTALL_ASPECT_ID])
  })
})

describe('aspect groups', () => {
  it('nests priced aspects under named groups', () => {
    const group = createJobAspectGroup({
      id: 'agroup_main',
      label: 'Main floor',
      sortOrder: 0,
    })
    const estimate = makeEstimate({
      jobAspectGroups: [group],
      jobAspects: buildDefaultJobAspects().map((a) => ({
        ...a,
        groupId: group.id,
      })),
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 4,
          hourlyRate: 75,
          aspectId: DEMO_ASPECT_ID,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 10,
          hourlyRate: 75,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })

    const packages = resolveAspectTotals(estimate)
    expect(packages.showAspectPricing).toBe(true)
    expect(packages.groups).toHaveLength(1)
    expect(packages.groups[0].label).toBe('Main floor')
    expect(packages.groups[0].aspects.map((a) => a.id).sort()).toEqual(
      [DEMO_ASPECT_ID, INSTALL_ASPECT_ID].sort(),
    )
  })

  it('places ungrouped aspects in an Other bucket when groups exist', () => {
    const group = createJobAspectGroup({
      id: 'agroup_stairs',
      label: 'Stairs',
      sortOrder: 0,
    })
    const aspects = buildDefaultJobAspects()
    aspects[0] = { ...aspects[0], groupId: group.id }
    const estimate = makeEstimate({
      jobAspectGroups: [group],
      jobAspects: aspects,
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 2,
          hourlyRate: 100,
          aspectId: DEMO_ASPECT_ID,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 5,
          hourlyRate: 100,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })

    const packages = resolveAspectTotals(estimate)
    expect(packages.groups.map((g) => g.label)).toEqual(['Stairs', 'Other'])
    expect(packages.groups[0].aspects[0].id).toBe(DEMO_ASPECT_ID)
    expect(packages.groups[1].aspects[0].id).toBe(INSTALL_ASPECT_ID)
  })
})

describe('resolveAspectTotals', () => {
  it('lists every aspect on the bid with its package price', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({
          id: '1',
          category: 'Install',
          hours: 10,
          hourlyRate: 75,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })
    const packages = resolveAspectTotals(estimate)
    expect(packages.showAspectPricing).toBe(true)
    expect(hasAspectPricing(estimate)).toBe(true)
    expect(packages.fullScopeTotal).toBe(750)
    expect(packages.requiredOnlyTotal).toBe(750)
    const demo = packages.aspects.find((a) => a.id === DEMO_ASPECT_ID)
    const install = packages.aspects.find((a) => a.id === INSTALL_ASPECT_ID)
    expect(demo?.amount).toBe(0)
    expect(install?.amount).toBe(750)
    expect(packages.aspects.map((a) => a.id).sort()).toEqual(
      [DEMO_ASPECT_ID, INSTALL_ASPECT_ID].sort(),
    )
  })

  it('reports floor sq ft per aspect and omits staircase', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({ id: 'a1', jobType: 'Install', length: 20, width: 10 }),
        makeArea({
          id: 'a2',
          jobType: 'Clean/Re-Coat',
          length: 10,
          width: 10,
        }),
        makeArea({
          id: 'stairs',
          type: 'staircase',
          jobType: 'Stairs',
          length: 10,
          width: 3,
          steps: 12,
        }),
      ],
      jobAspects: [
        ...buildDefaultJobAspects(),
        {
          id: 'aspect_job_clean_re_coat',
          label: 'Clean/Re-Coat',
          description: 'Clean/Re-Coat work',
          includes: ['Clean/Re-Coat scope'],
          optional: true,
          included: true,
          sortOrder: 3,
        },
        {
          id: STAIRCASE_ASPECT_ID,
          label: 'Staircase',
          description: 'Stairs',
          includes: ['Stair-rise labor'],
          optional: true,
          included: true,
          sortOrder: 4,
        },
      ],
      lineItems: [
        makeItem({
          id: '1',
          category: 'Install',
          hours: 1,
          hourlyRate: 75,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })
    const packages = resolveAspectTotals(estimate)
    expect(
      packages.aspects.find((a) => a.id === INSTALL_ASPECT_ID)?.squareFeet,
    ).toBe(200)
    expect(
      packages.aspects.find((a) => a.id === 'aspect_job_clean_re_coat')
        ?.squareFeet,
    ).toBe(100)
    expect(
      packages.aspects.find((a) => a.id === STAIRCASE_ASPECT_ID)?.squareFeet,
    ).toBeNull()
  })

  it('omits unchecked optional aspects from the default package total', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 4,
          hourlyRate: 75,
          aspectId: DEMO_ASPECT_ID,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 10,
          hourlyRate: 75,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
      jobAspects: buildDefaultJobAspects().map((a) =>
        a.id === DEMO_ASPECT_ID ? { ...a, included: false } : a,
      ),
    })
    const packages = resolveAspectTotals(estimate)
    expect(packages.aspects.find((a) => a.id === DEMO_ASPECT_ID)?.amount).toBe(
      300,
    )
    expect(packages.aspects.find((a) => a.id === DEMO_ASPECT_ID)?.included).toBe(
      false,
    )
    // Default package excludes demolition when not "Included by default"
    expect(packages.defaultPackageTotal).toBe(750)
    expect(packages.fullScopeTotal).toBe(1050)
    expect(packages.requiredOnlyTotal).toBe(750)
  })

  it('prices demolition as a delta from the full-scope total', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 4,
          hourlyRate: 75,
          aspectId: DEMO_ASPECT_ID,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 10,
          hourlyRate: 75,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })

    const packages = resolveAspectTotals(estimate)
    expect(packages.showAspectPricing).toBe(true)

    expect(packages.fullScopeTotal).toBe(1050)
    expect(packages.requiredOnlyTotal).toBe(750)

    const demo = packages.aspects.find((a) => a.id === DEMO_ASPECT_ID)
    const install = packages.aspects.find((a) => a.id === INSTALL_ASPECT_ID)
    expect(demo?.amount).toBe(300)
    expect(install?.amount).toBe(750)
    expect(demo?.optional).toBe(true)
    expect(install?.optional).toBe(false)
  })

  it('auto-tags untagged Carpet Demo lines to demolition', () => {
    const estimate = makeEstimate({
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 2,
          hourlyRate: 100,
          aspectId: undefined,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 5,
          hourlyRate: 100,
          aspectId: undefined,
        }),
      ],
    })
    const packages = resolveAspectTotals(estimate)
    expect(packages.showAspectPricing).toBe(true)
    expect(packages.fullScopeTotal).toBe(700)
    expect(packages.requiredOnlyTotal).toBe(500)
    expect(
      packages.aspects.find((a) => a.id === DEMO_ASPECT_ID)?.amount,
    ).toBe(200)
  })

  it('optional job-type aspect includes shared labor for its rooms', () => {
    // Install 100 + Clean Recoat 300. Blank vacuum @ 10h/1000 → 4 hrs full,
    // 1 hr without recoat. Delta $300 at $100/hr plus tagged recoat labor $50.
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
          id: 'a',
          name: 'Install room',
          jobType: 'Install',
          length: 10,
          width: 10,
        }),
        makeArea({
          id: 'b',
          name: 'Recoat room',
          jobType: 'Clear Recoat',
          length: 30,
          width: 10,
        }),
      ],
      jobAspects: [
        ...buildDefaultJobAspects(),
        {
          id: 'aspect_job_clear_recoat',
          label: 'Clear Recoat',
          description: 'Clear Recoat work',
          includes: [],
          optional: true,
          included: true,
          sortOrder: 2,
        },
      ],
      lineItems: [
        makeItem({
          id: 'vac',
          category: 'vacuum',
          hours: 0,
          hoursPer1000SqFt: 10,
          autoHours: true,
          hourlyRate: 100,
          aspectId: undefined,
        }),
        makeItem({
          id: 'coat',
          category: 'Clean w/ Buffer',
          hours: 0.5,
          hourlyRate: 100,
          aspectId: 'aspect_job_clear_recoat',
        }),
      ],
      areaHourlyRate: 100,
    })

    const packages = resolveAspectTotals(estimate)
    const recoat = packages.aspects.find(
      (a) => a.id === 'aspect_job_clear_recoat',
    )
    // Shared vacuum: (400-100)/1000*10*100 = $300 + tagged $50 = $350
    expect(recoat?.amount).toBe(350)
  })
})

describe('resolveScenarioTotals (room-based)', () => {
  it('does not show room scenarios for Install + Clear Recoat (aspect pricing instead)', () => {
    const estimate = makeEstimate({
      areas: [
        makeArea({ id: 'k', name: 'Kitchen', jobType: 'Install', length: 10, width: 10 }),
        makeArea({ id: 'h', name: 'Hall', jobType: 'Clear Recoat', length: 10, width: 10 }),
      ],
      jobAspects: [
        ...buildDefaultJobAspects(),
        {
          id: 'aspect_job_clear_recoat',
          label: 'Clear Recoat',
          description: 'Clear Recoat work',
          includes: ['Clear Recoat scope'],
          optional: true,
          included: true,
          sortOrder: 2,
        },
      ],
      lineItems: [
        makeItem({
          id: 'install',
          category: 'install',
          hours: 3,
          hourlyRate: 100,
          aspectId: INSTALL_ASPECT_ID,
        }),
        makeItem({
          id: 'coat',
          category: '1st',
          hours: 2,
          hourlyRate: 100,
          aspectId: 'aspect_job_clear_recoat',
        }),
      ],
    })

    expect(hasScenarioPricing(estimate)).toBe(false)
    expect(hasAspectPricing(estimate)).toBe(true)
    const packages = resolveAspectTotals(estimate)
    expect(
      packages.aspects.find((a) => a.id === 'aspect_job_clear_recoat')?.amount,
    ).toBe(200)
    expect(
      packages.aspects.find((a) => a.id === INSTALL_ASPECT_ID)?.amount,
    ).toBe(300)
  })

  it('shows Install / Refinish / Combined when rooms are mixed', () => {
    const estimate = makeEstimate({
      areas: [
        makeArea({ id: 'k', name: 'Kitchen', jobType: 'Install', length: 10, width: 10 }),
        makeArea({ id: 'h', name: 'Hall', jobType: 'Refinish', length: 10, width: 10 }),
      ],
      lineItems: [
        makeItem({
          id: 'install',
          category: 'install',
          hours: 3,
          hourlyRate: 100,
        }),
        makeItem({
          id: 'sand',
          category: 'fine bm',
          hours: 2,
          hourlyRate: 100,
        }),
      ],
    })

    expect(hasScenarioPricing(estimate)).toBe(true)
    // Mixed Install+Refinish uses scenario prices on the bid, not aspect deltas.
    expect(hasAspectPricing(estimate)).toBe(false)
    const scenarios = resolveScenarioTotals(estimate)
    expect(scenarios.scenarios).toHaveLength(3)
    expect(scenarios.installAloneTotal).toBeGreaterThan(0)
    expect(scenarios.refinishAloneTotal).toBeGreaterThan(0)
    expect(scenarios.combinedTotal).toBeGreaterThanOrEqual(
      scenarios.installAloneTotal,
    )
  })

  it('does not show room scenarios for install-only rooms', () => {
    const estimate = makeEstimate({
      areas: [makeArea({ id: 'a', jobType: 'Install' })],
      lineItems: [
        makeItem({
          id: 'demo',
          category: 'Carpet Demo',
          hours: 2,
          hourlyRate: 100,
          aspectId: DEMO_ASPECT_ID,
        }),
        makeItem({
          id: 'install',
          category: 'Install',
          hours: 5,
          hourlyRate: 100,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
    })
    expect(hasScenarioPricing(estimate)).toBe(false)
    expect(hasAspectPricing(estimate)).toBe(true)
  })
})

describe('syncStaircaseAspect', () => {
  it('creates a Staircase aspect and tags stair materials and worksheet lines', () => {
    const estimate = makeEstimate({
      areas: [
        {
          id: 'stair-1',
          type: 'staircase',
          name: 'Main stairs',
          jobType: 'Install',
          complexity: 0,
          length: 0,
          width: 0,
          steps: 12,
          landings: 1,
        },
      ],
      lineItems: [
        makeItem({
          id: 'rise',
          category: 'stair rise',
          autoStairHours: true,
          hoursPerStair: 0.25,
          aspectId: undefined,
        }),
        makeItem({
          id: 'install',
          category: 'install',
          hours: 8,
          aspectId: INSTALL_ASPECT_ID,
        }),
      ],
      materials: [
        {
          id: 'tread-1',
          materialId: 'mat_tread',
          name: 'Oak Tread',
          category: 'lumber',
          unit: 'each',
          unitPrice: 40,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 10,
          stairAuto: true,
          lumberPart: 'tread',
          aspectId: undefined,
        },
        {
          id: 'floor-1',
          materialId: 'mat_floor',
          name: 'Oak',
          category: 'lumber',
          unit: 'sqft',
          unitPrice: 5,
          coverageSqFt: 1,
          coats: 1,
          widthIn: 3.25,
          supplier: '',
          autoQuantity: true,
          quantity: 0,
          aspectId: INSTALL_ASPECT_ID,
        },
      ],
    })

    const synced = syncStaircaseAspect(estimate)
    expect(synced.jobAspects.some((a) => a.id === STAIRCASE_ASPECT_ID)).toBe(
      true,
    )
    expect(
      synced.jobAspects.find((a) => a.id === STAIRCASE_ASPECT_ID)?.label,
    ).toBe('Staircase')
    expect(synced.lineItems.find((i) => i.id === 'rise')?.aspectId).toBe(
      STAIRCASE_ASPECT_ID,
    )
    expect(synced.lineItems.find((i) => i.id === 'install')?.aspectId).toBe(
      INSTALL_ASPECT_ID,
    )
    expect(synced.materials.find((m) => m.id === 'tread-1')?.aspectId).toBe(
      STAIRCASE_ASPECT_ID,
    )
    expect(synced.materials.find((m) => m.id === 'floor-1')?.aspectId).toBe(
      INSTALL_ASPECT_ID,
    )
  })

  it('preserves a manually chosen aspect on stair materials', () => {
    const estimate = makeEstimate({
      areas: [
        {
          id: 'stair-1',
          type: 'staircase',
          name: 'Main stairs',
          jobType: 'Stairs',
          complexity: 0,
          length: 10,
          width: 3,
          steps: 12,
          landings: 1,
        },
      ],
      materials: [
        {
          id: 'tread-1',
          materialId: 'mat_tread',
          name: 'Oak Tread',
          category: 'lumber',
          unit: 'each',
          unitPrice: 40,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 10,
          stairAuto: true,
          lumberPart: 'tread',
          aspectId: INSTALL_ASPECT_ID,
        },
      ],
    })

    const synced = syncStaircaseAspect(estimate)
    expect(synced.materials[0].aspectId).toBe(INSTALL_ASPECT_ID)
  })

  it('removes the Staircase aspect when no staircases remain', () => {
    const estimate = makeEstimate({
      areas: [],
      jobAspects: [
        ...buildDefaultJobAspects(),
        {
          id: STAIRCASE_ASPECT_ID,
          label: 'Staircase',
          description: '',
          includes: ['Stair millwork'],
          optional: true,
          included: true,
          sortOrder: 2,
        },
      ],
      lineItems: [
        makeItem({
          id: 'rise',
          category: 'stair rise',
          autoStairHours: true,
          aspectId: STAIRCASE_ASPECT_ID,
        }),
      ],
      materials: [
        {
          id: 'tread-1',
          materialId: 'mat_tread',
          name: 'Oak Tread',
          category: 'lumber',
          unit: 'each',
          unitPrice: 40,
          coverageSqFt: 0,
          coats: 1,
          widthIn: 0,
          supplier: '',
          autoQuantity: false,
          quantity: 10,
          stairAuto: true,
          lumberPart: 'tread',
          aspectId: STAIRCASE_ASPECT_ID,
        },
      ],
    })

    const synced = syncStaircaseAspect(estimate)
    expect(synced.jobAspects.some((a) => a.id === STAIRCASE_ASPECT_ID)).toBe(
      false,
    )
    expect(synced.lineItems[0].aspectId).toBeUndefined()
    expect(synced.materials[0].aspectId).toBeUndefined()
  })
})
