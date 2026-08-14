import { describe, expect, it } from 'vitest'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area } from '../types/estimate'
import {
  aspectIdForJobType,
  DEMO_ASPECT_ID,
  INSTALL_ASPECT_ID,
  REFINISH_ASPECT_ID,
} from './jobAspects'
import { createEstimate } from './estimateFactory'
import {
  effectiveJobTypesOnEstimate,
  ensureMaterialsForJobTypes,
  ensureWorksheetForJobTypes,
  lineItemsFromProfile,
  materialsFromProfile,
  profileHasSelections,
  resolveJobTypeSeeding,
  syncJobTypeProfileAspects,
} from './jobTypeProfile'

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

describe('jobTypeProfile', () => {
  const settings = buildDefaultSettings()

  it('seeds install estimates with install-focused worksheet lines', () => {
    const items = lineItemsFromProfile(settings, 'Install, Sand and Finish')
    const names = items.map((i) => i.category)
    expect(names).toContain('Flooring Install')
    expect(names).toContain('Estimate/office')
    expect(names).toContain('Big Machine Rough Sand (50 grit)')
  })

  it('seeds refinish estimates with sanding and finish lines', () => {
    const items = lineItemsFromProfile(settings, 'Refinish')
    const names = items.map((i) => i.category)
    expect(names).toContain('Big Machine Rough Sand (50 grit)')
    expect(names).toContain('Stain/Seal')
    expect(names).not.toContain('Flooring Install')
  })

  it('seeds worksheet lines in profile categoryIds order', () => {
    const a = settings.categories[0]!
    const b = settings.categories[1]!
    const c = settings.categories[2]!
    const custom = {
      ...settings,
      jobTypeProfiles: [
        {
          jobType: 'Custom Order',
          categoryIds: [c.id, a.id, b.id],
          materialIds: [],
        },
      ],
    }
    const names = lineItemsFromProfile(custom, 'Custom Order').map(
      (i) => i.category,
    )
    expect(names).toEqual([c.name, a.name, b.name])
  })

  it('seeds materials in profile materialIds order', () => {
    const a = settings.materialCatalog[0]!
    const b = settings.materialCatalog[1]!
    const c = settings.materialCatalog[2]!
    const custom = {
      ...settings,
      jobTypeProfiles: [
        {
          jobType: 'Custom Order',
          categoryIds: [],
          materialIds: [c.id, a.id, b.id],
        },
      ],
    }
    const ids = materialsFromProfile(custom, 'Custom Order').map(
      (m) => m.materialId,
    )
    expect(ids).toEqual([c.id, a.id, b.id])
  })

  it('loads refinish materials for refinish jobs', () => {
    const materials = materialsFromProfile(settings, 'Refinish')
    expect(materials.length).toBeGreaterThan(0)
    expect(materials.some((m) => m.category === 'abrasive')).toBe(true)
  })

  it('loads finishes and abrasives for Clean/Re-Coat when profile is configured', () => {
    const clear = settings.jobTypeProfiles.find((p) => p.jobType === 'Clean and Re-Coat')
    expect(clear).toBeTruthy()
    const withClean = {
      ...settings,
      jobTypes: [...settings.jobTypes, 'Clean/Re-Coat'],
      jobTypeProfiles: [
        ...settings.jobTypeProfiles,
        { ...clear!, jobType: 'Clean/Re-Coat' },
      ],
    }
    const materials = materialsFromProfile(withClean, 'Clean/Re-Coat')
    expect(
      materials.some(
        (m) =>
          m.category === 'finish' ||
          m.category === 'abrasive' ||
          m.category === 'oil' ||
          m.category === 'stain',
      ),
    ).toBe(true)
  })

  it('loads fasteners for install jobs', () => {
    const materials = materialsFromProfile(settings, 'Install, Sand and Finish')
    expect(materials.some((m) => m.category === 'fastener')).toBe(true)
  })

  it('loads glue and nails for patch jobs', () => {
    const materials = materialsFromProfile(settings, 'Patch')
    expect(materials.some((m) => m.category === 'adhesive')).toBe(true)
    expect(materials.some((m) => m.category === 'fastener')).toBe(true)
  })

  it('loads abrasives for Stairs jobs', () => {
    const materials = materialsFromProfile(settings, 'Stairs')
    expect(materials.some((m) => m.category === 'abrasive')).toBe(true)
    expect(materials.some((m) => m.category === 'lumber')).toBe(false)
  })

  it('includes Stairs when a staircase area uses that profile', () => {
    const types = effectiveJobTypesOnEstimate(
      [area({ id: 's1', type: 'staircase', jobType: 'Stairs' })],
      'Install, Sand and Finish',
    )
    expect(types).toContain('Stairs')
    expect(types).toContain('Install, Sand and Finish')
  })

  it('seeds nothing when the job-type profile has no selections', () => {
    const emptyProfileSettings = {
      ...settings,
      jobTypeProfiles: [
        { jobType: 'Custom', categoryIds: [], materialIds: [] },
      ],
    }
    expect(profileHasSelections(emptyProfileSettings.jobTypeProfiles[0])).toBe(
      false,
    )
    expect(lineItemsFromProfile(emptyProfileSettings, 'Custom')).toEqual([])
    expect(materialsFromProfile(emptyProfileSettings, 'Custom')).toEqual([])
  })

  it('seeds nothing for unknown job types with no configured profile', () => {
    expect(lineItemsFromProfile(settings, 'Unknown Job Type')).toEqual([])
    expect(materialsFromProfile(settings, 'Unknown Job Type')).toEqual([])
  })

  it('does not auto-add adhesive companions unless listed on the profile', () => {
    const install = settings.jobTypeProfiles.find((p) => p.jobType === 'Install, Sand and Finish')
    expect(install).toBeTruthy()
    const lumber = settings.materialCatalog.find(
      (m) => m.category === 'lumber' && m.widthIn > settings.adhesiveWidthThresholdIn,
    )
    const adhesive = settings.materialCatalog.find((m) => m.category === 'adhesive')
    expect(lumber && adhesive).toBeTruthy()
    const lumberOnly = {
      ...settings,
      jobTypeProfiles: [
        {
          jobType: 'Install, Sand and Finish',
          categoryIds: install!.categoryIds,
          materialIds: [lumber!.id],
        },
      ],
    }
    const materials = materialsFromProfile(lumberOnly, 'Install, Sand and Finish')
    expect(materials.map((m) => m.materialId)).toEqual([lumber!.id])
    expect(materials.some((m) => m.autoAdded)).toBe(false)
  })

  it('preserves stair-auto materials when reseeding', () => {
    const stairLine = {
      id: 'mat_stair',
      materialId: 'x',
      name: 'Tread',
      category: 'lumber' as const,
      unit: 'each',
      unitPrice: 10,
      coverageSqFt: 0,
      coats: 1,
      widthIn: 0,
      supplier: '',
      autoQuantity: false,
      quantity: 4,
      stairAuto: true,
    }
    const { materials } = resolveJobTypeSeeding(settings, 'Refinish', [
      stairLine,
    ])
    expect(materials.some((m) => m.stairAuto)).toBe(true)
    expect(materials.some((m) => m.category === 'abrasive')).toBe(true)
  })

  it('createEstimate uses the default job type profile', () => {
    const estimate = createEstimate(settings)
    const names = estimate.lineItems.map((i) => i.category)
    expect(names).toContain('Flooring Install')
    expect(estimate.materials.some((m) => m.category === 'fastener')).toBe(true)
  })

  it('unions install and refinish worksheet lines for mixed rooms', () => {
    const areas = [
      area({ id: 'a', jobType: 'Install, Sand and Finish', length: 10, width: 10 }),
      area({ id: 'b', jobType: 'Refinish', length: 12, width: 12 }),
    ]
    const types = effectiveJobTypesOnEstimate(areas, 'Refinish')
    expect(types.map((t) => t.toLowerCase())).toEqual(
      expect.arrayContaining(['refinish', 'install, sand and finish']),
    )
    const refinishOnly = lineItemsFromProfile(settings, 'Refinish')
    const merged = ensureWorksheetForJobTypes(refinishOnly, settings, types)
    const names = merged.map((i) => i.category)
    expect(names).toContain('Big Machine Rough Sand (50 grit)')
    expect(names).toContain('Flooring Install')
  })

  it('adds patch materials when a nested patch is present on a refinish job', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish' }),
      area({
        id: 'patch',
        parentId: 'living',
        jobType: 'Patch',
        length: 4,
        width: 5,
      }),
    ]
    const types = effectiveJobTypesOnEstimate(areas, 'Refinish')
    expect(types.map((t) => t.toLowerCase())).toContain('patch')
    const refinishMats = materialsFromProfile(settings, 'Refinish')
    const merged = ensureMaterialsForJobTypes(refinishMats, settings, types)
    expect(merged.some((m) => m.category === 'fastener')).toBe(true)
    expect(merged.some((m) => m.category === 'adhesive')).toBe(true)
  })

  it('does not re-add materials the user omitted', () => {
    const types = ['Patch']
    const patchMats = materialsFromProfile(settings, 'Patch')
    const fastener = patchMats.find((m) => m.category === 'fastener')
    expect(fastener).toBeTruthy()
    const omitted = [fastener!.materialId]
    const without = patchMats.filter((m) => m.materialId !== fastener!.materialId)
    const merged = ensureMaterialsForJobTypes(
      without,
      settings,
      types,
      omitted,
    )
    expect(merged.some((m) => m.materialId === fastener!.materialId)).toBe(
      false,
    )
  })

  it('does not re-add worksheet categories the user omitted', () => {
    const types = ['Install']
    const installLines = lineItemsFromProfile(settings, 'Install, Sand and Finish')
    const install = installLines.find(
      (i) => i.category.trim().toLowerCase() === 'flooring install',
    )
    expect(install).toBeTruthy()
    const without = installLines.filter((i) => i.id !== install!.id)
    const merged = ensureWorksheetForJobTypes(without, settings, types, [
      'flooring install',
    ])
    expect(
      merged.some(
        (i) => i.category.trim().toLowerCase() === 'flooring install',
      ),
    ).toBe(false)
  })

  it('tags seeded profile lines to the job-type aspect (demo categories stay on Demolition)', () => {
    const items = lineItemsFromProfile(settings, 'Refinish')
    expect(items.length).toBeGreaterThan(0)
    expect(
      items
        .filter((i) => i.category.trim().toLowerCase() !== 'carpet demo')
        .filter((i) => i.category.trim().toLowerCase() !== 'baseboard r&r')
        .every((i) => i.aspectId === REFINISH_ASPECT_ID),
    ).toBe(true)
  })

  it('tags clear recoat materials to the Clear Recoat aspect', () => {
    const materials = materialsFromProfile(settings, 'Clean and Re-Coat')
    expect(materials.length).toBeGreaterThan(0)
    expect(
      materials.every((m) => m.aspectId === 'aspect_job_clean_and_re_coat'),
    ).toBe(true)
  })

  it('creates an optional Clear Recoat aspect when added beside Install', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install, Sand and Finish'
    estimate.areas = [
      area({ id: 'a', jobType: 'Install, Sand and Finish', name: 'Kitchen' }),
      area({ id: 'b', jobType: 'Clean and Re-Coat', name: 'Hall' }),
    ]
    estimate.lineItems = ensureWorksheetForJobTypes(
      lineItemsFromProfile(settings, 'Install, Sand and Finish'),
      settings,
      ['Install, Sand and Finish', 'Clean and Re-Coat'],
    )
    estimate.materials = ensureMaterialsForJobTypes(
      materialsFromProfile(settings, 'Install, Sand and Finish'),
      settings,
      ['Install, Sand and Finish', 'Clean and Re-Coat'],
    )

    const synced = syncJobTypeProfileAspects(estimate, settings)
    const recoat = synced.jobAspects.find(
      (a) => a.id === 'aspect_job_clean_and_re_coat',
    )
    expect(recoat).toBeTruthy()
    expect(recoat?.optional).toBe(true)
    expect(recoat?.label).toBe('Clean and Re-Coat')
    expect(
      synced.materials.some(
        (m) => m.aspectId === 'aspect_job_clean_and_re_coat',
      ),
    ).toBe(true)
    expect(
      synced.lineItems.some(
        (i) => i.aspectId === 'aspect_job_clean_and_re_coat',
      ),
    ).toBe(true)
  })

  it('preserves user-chosen job-type aspect tags on worksheet and materials', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install'
    estimate.areas = [area({ id: 'a', jobType: 'Install, Sand and Finish' })]
    estimate.materials = materialsFromProfile(settings, 'Install, Sand and Finish').map((m) => ({
      ...m,
      aspectId: INSTALL_ASPECT_ID,
    }))
    estimate.lineItems = lineItemsFromProfile(settings, 'Install, Sand and Finish').map((i) =>
      i.category.trim().toLowerCase() === 'stair rise'
        ? i
        : { ...i, aspectId: INSTALL_ASPECT_ID },
    )

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(
      synced.materials
        .filter((m) => !m.stairAuto)
        .every((m) => m.aspectId === INSTALL_ASPECT_ID),
    ).toBe(true)
    expect(
      synced.lineItems
        .filter((i) => i.category.trim().toLowerCase() !== 'stair rise')
        .every(
          (i) =>
            i.aspectId === INSTALL_ASPECT_ID || i.aspectId === DEMO_ASPECT_ID,
        ),
    ).toBe(true)
  })

  it('preserves All profiles (blank aspect) chosen by the user', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install'
    estimate.areas = [
      area({ id: 'a', jobType: 'Install, Sand and Finish' }),
      area({ id: 'b', jobType: 'Clean and Re-Coat' }),
    ]
    const install = lineItemsFromProfile(settings, 'Install, Sand and Finish').find(
      (i) => i.category.trim().toLowerCase() === 'flooring install',
    )
    expect(install).toBeTruthy()
    estimate.lineItems = [{ ...install!, aspectId: undefined }]
    estimate.materials = []

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.lineItems[0].aspectId).toBeUndefined()
  })

  it('preserves a manually chosen material aspect over profile retagging', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Refinish'
    estimate.areas = [area({ id: 'a', jobType: 'Refinish' })]
    const abrasive = materialsFromProfile(settings, 'Refinish').find(
      (m) => m.category === 'abrasive',
    )
    expect(abrasive).toBeTruthy()
    estimate.materials = [{ ...abrasive!, aspectId: DEMO_ASPECT_ID }]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.materials[0].aspectId).toBe(DEMO_ASPECT_ID)
  })

  it('preserves a manually chosen Install aspect on materials', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install'
    estimate.areas = [area({ id: 'a', jobType: 'Install, Sand and Finish' })]
    const material = materialsFromProfile(settings, 'Install, Sand and Finish')[0]
    expect(material).toBeTruthy()
    estimate.materials = [{ ...material!, aspectId: INSTALL_ASPECT_ID }]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.materials[0].aspectId).toBe(INSTALL_ASPECT_ID)
  })

  it('adds an aspect for each active job-type profile on the estimate', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install'
    estimate.areas = [
      area({ id: 'a', jobType: 'Install, Sand and Finish', name: 'Kitchen' }),
      area({ id: 'b', jobType: 'Refinish', name: 'Hall' }),
    ]
    estimate.lineItems = [
      ...lineItemsFromProfile(settings, 'Install, Sand and Finish'),
      ...lineItemsFromProfile(settings, 'Refinish').filter(
        (item) =>
          !lineItemsFromProfile(settings, 'Install, Sand and Finish').some(
            (i) =>
              i.category.trim().toLowerCase() ===
              item.category.trim().toLowerCase(),
          ),
      ),
    ]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    const ids = synced.jobAspects.map((a) => a.id)
    expect(ids).toContain(INSTALL_ASPECT_ID)
    expect(ids).toContain(REFINISH_ASPECT_ID)
    expect(ids).toContain(DEMO_ASPECT_ID)
    expect(
      synced.jobAspects.find((a) => a.id === REFINISH_ASPECT_ID)?.label,
    ).toBe('Refinish')
  })

  it('preserves a custom aspect label on sync', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Refinish'
    estimate.areas = [area({ id: 'a', jobType: 'Refinish' })]
    estimate.jobAspects = [
      {
        id: REFINISH_ASPECT_ID,
        label: 'Sand & Finish',
        description: 'Custom scope note',
        includes: ['Custom include'],
        optional: false,
        included: true,
        sortOrder: 0,
      },
    ]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    const refinish = synced.jobAspects.find((a) => a.id === REFINISH_ASPECT_ID)
    expect(refinish?.label).toBe('Sand & Finish')
    expect(refinish?.description).toBe('Custom scope note')
    expect(refinish?.includes).toEqual(['Custom include'])
  })

  it('removes managed profile aspects when that job type is no longer used', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Refinish'
    estimate.areas = [area({ id: 'a', jobType: 'Refinish' })]
    // Start with defaults that include Install
    expect(estimate.jobAspects.some((a) => a.id === INSTALL_ASPECT_ID)).toBe(
      true,
    )

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.jobAspects.some((a) => a.id === INSTALL_ASPECT_ID)).toBe(
      false,
    )
    expect(synced.jobAspects.some((a) => a.id === REFINISH_ASPECT_ID)).toBe(
      true,
    )
    expect(synced.jobAspects.some((a) => a.id === DEMO_ASPECT_ID)).toBe(true)
  })

  it('maps aspectIdForJobType for compound names', () => {
    expect(aspectIdForJobType('Install')).toBe(INSTALL_ASPECT_ID)
    expect(aspectIdForJobType('Refinish')).toBe(REFINISH_ASPECT_ID)
    expect(aspectIdForJobType('Clean and Re-Coat')).toBe(
      'aspect_job_clean_and_re_coat',
    )
    expect(aspectIdForJobType('Refinish Plus Install')).toBe(
      'aspect_job_refinish_plus_install',
    )
  })

  it('does not create a Stairs job-type aspect (Staircase covers stairs)', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Stairs'
    estimate.areas = [
      area({ id: 's1', type: 'staircase', jobType: 'Stairs', name: 'Stairs' }),
    ]
    estimate.jobAspects = [
      ...estimate.jobAspects,
      {
        id: 'aspect_job_stairs',
        label: 'Stairs',
        description: 'Stairs work',
        includes: ['Stairs scope'],
        optional: false,
        included: true,
        sortOrder: 9,
      },
    ]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.jobAspects.some((a) => a.id === 'aspect_job_stairs')).toBe(
      false,
    )
  })

  it('does not recreate aspects the user omitted', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install'
    estimate.areas = [area({ id: 'a', jobType: 'Install, Sand and Finish' })]
    estimate.omittedAspectIds = [INSTALL_ASPECT_ID]
    estimate.jobAspects = estimate.jobAspects.filter(
      (a) => a.id !== INSTALL_ASPECT_ID,
    )

    const synced = syncJobTypeProfileAspects(estimate, settings)
    expect(synced.jobAspects.some((a) => a.id === INSTALL_ASPECT_ID)).toBe(
      false,
    )
  })

  it('preserves unchecking Optional on secondary job-type aspects', () => {
    const estimate = createEstimate(settings)
    estimate.job.jobType = 'Install, Sand and Finish'
    estimate.areas = [
      area({ id: 'a1', jobType: 'Install, Sand and Finish' }),
      area({ id: 'a2', jobType: 'Clean and Re-Coat' }),
    ]
    estimate.jobAspects = [
      ...estimate.jobAspects,
      {
        id: 'aspect_job_clean_and_re_coat',
        label: 'Clean and Re-Coat',
        description: 'Clean and Re-Coat work',
        includes: ['Clean and Re-Coat scope'],
        optional: false,
        included: true,
        sortOrder: 5,
      },
    ]

    const synced = syncJobTypeProfileAspects(estimate, settings)
    const recoat = synced.jobAspects.find(
      (a) => a.id === 'aspect_job_clean_and_re_coat',
    )
    expect(recoat?.optional).toBe(false)
  })
})
