import { describe, expect, it } from 'vitest'
import {
  bidDescriptionForAspect,
  bidLineMatchesAspect,
  bidLinesFromSettings,
  bidLinesOutsideAspects,
  bidTemplateIdForJobType,
  createDefaultBid,
  isJobTypeBidLine,
  normalizeBidLines,
  resolveBidLines,
  syncJobTypeBidLines,
} from './bidLines'
import { INSTALL_ASPECT_ID, STAIRCASE_ASPECT_ID } from './jobAspects'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area, Estimate } from '../types/estimate'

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

  it('adds a bid line for each active job type', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Install',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [
        makeArea({ id: 'a', jobType: 'Install' }),
        makeArea({ id: 'b', jobType: 'Refinish' }),
        makeArea({
          id: 's',
          type: 'staircase',
          jobType: 'Stairs',
          steps: 12,
          landings: 1,
        }),
      ],
    })

    const lines = syncJobTypeBidLines(estimate)
    const jobLines = lines.filter(isJobTypeBidLine)
    expect(jobLines.map((l) => l.title)).toEqual([
      'Install',
      'Refinish',
      'Stairs',
    ])
    expect(jobLines.map((l) => l.templateId)).toEqual([
      bidTemplateIdForJobType('Install'),
      bidTemplateIdForJobType('Refinish'),
      bidTemplateIdForJobType('Stairs'),
    ])
    expect(lines.some((l) => l.title === 'Labor')).toBe(true)
  })

  it('removes job-type bid lines that are no longer used', () => {
    const estimate = makeEstimate({
      job: {
        jobType: 'Refinish',
        squareFeet: 0,
        floorType: '',
        description: '',
        notes: '',
      },
      areas: [makeArea({ id: 'a', jobType: 'Refinish' })],
      bid: {
        terms: '',
        lines: [
          {
            id: 'bl_old',
            templateId: bidTemplateIdForJobType('Install'),
            title: 'Install',
            description: '',
          },
          { id: 'bl_labor', title: 'Labor', description: '' },
        ],
      },
    })

    const lines = syncJobTypeBidLines(estimate)
    expect(
      lines.some((l) => l.title === 'Install' && isJobTypeBidLine(l)),
    ).toBe(false)
    expect(
      lines.some((l) => l.title === 'Refinish' && isJobTypeBidLine(l)),
    ).toBe(true)
    expect(lines.some((l) => l.title === 'Labor')).toBe(true)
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
    ).toEqual({ richText: 'New wood', bullets: [] })
  })
})
