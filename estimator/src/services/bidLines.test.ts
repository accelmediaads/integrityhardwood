import { describe, expect, it } from 'vitest'
import {
  bidDescriptionForAspect,
  bidLineMatchesAspect,
  bidLinesFromSettings,
  bidLinesOutsideAspects,
  bidTemplateIdForJobType,
  createDefaultBid,
  isJobTypeBidLine,
  jobTypeBidLinesNeedSync,
  normalizeBidLines,
  resolveBidLines,
  syncJobTypeBidLines,
} from './bidLines'
import { INSTALL_ASPECT_ID, STAIRCASE_ASPECT_ID } from './jobAspects'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Estimate } from '../types/estimate'

function makeEstimate(partial: Partial<Estimate>): Estimate {
  const settings = buildDefaultSettings()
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
      squareFeet: 0,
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
    bid: createDefaultBid(settings),
    photos: [],
    files: [],
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  }
}

describe('bidLinesFromSettings', () => {
  it('copies template title and description onto estimate lines', () => {
    const lines = bidLinesFromSettings([
      { id: 't1', title: 'Labor', description: 'Refinish all rooms' },
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      templateId: 't1',
      title: 'Labor',
      description: 'Refinish all rooms',
    })
  })
})

describe('normalizeBidLines', () => {
  it('migrates legacy description-only lines to title', () => {
    expect(
      normalizeBidLines([{ id: 'bl1', description: 'Labor - Refinish' }]),
    ).toEqual([
      {
        id: 'bl1',
        templateId: undefined,
        title: 'Labor - Refinish',
        description: '',
        hidden: undefined,
      },
    ])
  })
})

describe('resolveBidLines', () => {
  it('returns visible title and description without amounts', () => {
    const estimate = makeEstimate({
      bid: {
        terms: '',
        lines: [
          { id: 'bl1', title: 'Labor', description: 'Sand & finish' },
          { id: 'bl2', title: 'Materials', description: '' },
        ],
      },
    })
    const lines = resolveBidLines(estimate)
    expect(lines).toEqual([
      { id: 'bl1', title: 'Labor', description: 'Sand & finish' },
      { id: 'bl2', title: 'Materials', description: '' },
    ])
  })

  it('omits hidden lines', () => {
    const estimate = makeEstimate({
      bid: {
        terms: '',
        lines: [
          { id: 'bl1', title: 'Labor', description: '', hidden: true },
          { id: 'bl2', title: 'Trip', description: '' },
        ],
      },
    })
    const lines = resolveBidLines(estimate)
    expect(lines).toEqual([{ id: 'bl2', title: 'Trip', description: '' }])
  })
})

describe('syncJobTypeBidLines', () => {
  it('strips auto-managed job-type bid lines and keeps custom lines', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      bid: {
        terms: '',
        lines: [
          {
            id: 'bl_install',
            templateId: bidTemplateIdForJobType('Install'),
            title: 'Install',
            description: 'New wood',
          },
          {
            id: 'bl_refinish',
            templateId: bidTemplateIdForJobType('Refinish'),
            title: 'Refinish',
            description: '',
          },
          { id: 'bl_labor', title: 'Labor', description: 'Crew' },
        ],
      },
    })

    expect(jobTypeBidLinesNeedSync(estimate)).toBe(true)
    const lines = syncJobTypeBidLines(estimate)
    expect(lines.some(isJobTypeBidLine)).toBe(false)
    expect(lines).toEqual([
      { id: 'bl_labor', title: 'Labor', description: 'Crew' },
    ])
    expect(jobTypeBidLinesNeedSync({ ...estimate, bid: { terms: '', lines } })).toBe(
      false,
    )
  })

  it('does not create job-type bid lines from active rooms', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        {
          id: 'a',
          type: 'room',
          name: 'Living',
          complexity: 0,
          length: 10,
          width: 10,
          steps: 0,
          landings: 0,
          jobType: 'Install',
        },
        {
          id: 'b',
          type: 'room',
          name: 'Hall',
          complexity: 0,
          length: 10,
          width: 10,
          steps: 0,
          landings: 0,
          jobType: 'Refinish',
        },
      ],
      bid: {
        terms: '',
        lines: [{ id: 'bl_labor', title: 'Labor', description: '' }],
      },
    })

    expect(jobTypeBidLinesNeedSync(estimate)).toBe(false)
    expect(syncJobTypeBidLines(estimate).map((l) => l.title)).toEqual(['Labor'])
  })
})

describe('bid line / aspect merge helpers', () => {
  it('matches job-type bid lines to aspects and keeps extras', () => {
    expect(
      bidLineMatchesAspect(
        {
          title: 'Install',
          templateId: bidTemplateIdForJobType('Install'),
        },
        { id: INSTALL_ASPECT_ID, label: 'Install' },
      ),
    ).toBe(true)
    expect(
      bidLineMatchesAspect(
        { title: 'Stairs', templateId: bidTemplateIdForJobType('Stairs') },
        { id: STAIRCASE_ASPECT_ID, label: 'Staircase' },
      ),
    ).toBe(true)

    const lines = resolveBidLines(
      makeEstimate({
        bid: {
          terms: '',
          lines: [
            {
              id: '1',
              templateId: bidTemplateIdForJobType('Install'),
              title: 'Install',
              description: 'New wood',
            },
            { id: '2', title: 'Labor', description: 'Crew' },
          ],
        },
      }),
    )
    const aspects = [{ id: INSTALL_ASPECT_ID, label: 'Install' }]
    expect(bidLinesOutsideAspects(lines, aspects).map((l) => l.title)).toEqual([
      'Labor',
    ])
    expect(
      bidDescriptionForAspect(
        {
          id: INSTALL_ASPECT_ID,
          label: 'Install',
          includes: ['Install scope'],
          description: 'Install work',
        },
        lines,
      ),
    ).toEqual({ richText: 'Install work', bullets: [] })
  })

  it('falls back to matching bid line, then includes', () => {
    const lines = resolveBidLines(
      makeEstimate({
        bid: {
          terms: '',
          lines: [
            {
              id: '1',
              templateId: bidTemplateIdForJobType('Install'),
              title: 'Install',
              description: 'From bid line',
            },
          ],
        },
      }),
    )
    expect(
      bidDescriptionForAspect(
        {
          id: INSTALL_ASPECT_ID,
          label: 'Install',
          includes: ['Worksheet item'],
          description: '',
        },
        lines,
      ),
    ).toEqual({ richText: 'From bid line', bullets: [] })
    expect(
      bidDescriptionForAspect(
        {
          id: INSTALL_ASPECT_ID,
          label: 'Install',
          includes: ['Worksheet item'],
          description: '',
        },
        [],
      ),
    ).toEqual({ richText: '', bullets: ['Worksheet item'] })
  })
})
