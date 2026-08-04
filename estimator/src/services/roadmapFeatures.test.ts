import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import {
  DEFAULT_LIST_FILTERS,
  filterAndSortEstimates,
} from './estimateList'
import {
  isExtendedFollowUpDue,
  listDueExtendedFollowUps,
  listStaleFollowUps,
  listUpcomingExtendedFollowUps,
  needsFollowUp,
} from './followUp'
import { buildJobIcs } from './ics'
import {
  isFinishedJob,
  listFinishedJobs,
  remindersForEstimate,
} from './reminders'
import { listScheduledJobs } from './schedule'
import {
  buildMonthlySummaries,
  estimatesToCsv,
} from './csvExport'
import { buildMaterialsPullSheet } from './materialsPull'

function baseEstimate(overrides: Partial<Estimate> = {}): Estimate {
  const now = Date.UTC(2026, 6, 20)
  return {
    id: 'est-1',
    status: 'draft',
    customer: {
      name: 'Alice Smith',
      address: '1 Oak St',
      city: 'Portland',
      state: 'OR',
      zip: '97201',
      phone: '555-0100',
      email: 'a@example.com',
    },
    dates: {
      estimateDate: '2026-07-01',
      startDate: '',
      completionDate: '',
    },
    job: {
      jobType: 'Refinish',
      squareFeet: 500,
      floorType: 'Oak',
      description: 'Sand and finish',
      notes: '',
    },
    lineItems: [],
    areas: [],
    areaHourlyRate: 75,
    areaRates: {
      hoursPer100SqFt: 3,
      hoursPerStair: 0.25,
      hoursPerLanding: 0.5,
    },
    materials: [],
    stairParts: {
      treadMaterialId: '',
      riserMaterialId: '',
      bullnoseMaterialId: '',
    },
    floorOptions: [],
    jobAspects: [],
    jobAspectGroups: [],
    wasteFactor: 10,
    weaves: 0,
    hoursPerWeave: 2.5,
    complexity: 0,
    taxRate: 0,
    markupRate: 0,
    minimumCharge: 0,
    tripFee: 0,
    bid: { terms: '', lines: [] },
    photos: [],
    files: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('filterAndSortEstimates', () => {
  const list = [
    baseEstimate({
      id: 'a',
      customer: { ...baseEstimate().customer, name: 'Zoe', city: 'Seattle' },
      status: 'sent',
      dates: { estimateDate: '2026-06-01', startDate: '', completionDate: '' },
      updatedAt: 3,
    }),
    baseEstimate({
      id: 'b',
      customer: { ...baseEstimate().customer, name: 'Ann', city: 'Portland' },
      status: 'accepted',
      dates: { estimateDate: '2026-07-10', startDate: '', completionDate: '' },
      updatedAt: 1,
    }),
  ]

  it('filters by status and query', () => {
    const filtered = filterAndSortEstimates(list, {
      ...DEFAULT_LIST_FILTERS,
      status: 'sent',
      query: 'seattle',
    })
    expect(filtered.map((e) => e.id)).toEqual(['a'])
  })

  it('sorts by customer ascending', () => {
    const sorted = filterAndSortEstimates(list, {
      ...DEFAULT_LIST_FILTERS,
      sortKey: 'customer',
      sortDir: 'asc',
    })
    expect(sorted.map((e) => e.customer.name)).toEqual(['Ann', 'Zoe'])
  })
})

describe('followUp', () => {
  it('flags sent bids older than stale window', () => {
    const now = Date.UTC(2026, 6, 20)
    const stale = baseEstimate({
      status: 'sent',
      dates: {
        estimateDate: '2026-07-01',
        startDate: '',
        completionDate: '',
      },
    })
    expect(needsFollowUp(stale, now)).toBe(true)
    expect(listStaleFollowUps([stale], now)).toHaveLength(1)
  })

  it('clears after recent follow-up', () => {
    const now = Date.UTC(2026, 6, 20)
    const fresh = baseEstimate({
      status: 'sent',
      dates: {
        estimateDate: '2026-07-01',
        startDate: '',
        completionDate: '',
      },
      lastFollowedUpAt: Date.UTC(2026, 6, 18),
    })
    expect(needsFollowUp(fresh, now)).toBe(false)
  })

  it('flags extended follow-ups when inquire date arrives', () => {
    const now = new Date(2026, 9, 1) // Oct 1 2026 local
    const due = baseEstimate({
      extendedFollowUp: {
        category: 'Seasonal',
        inquireDate: '2026-10-01',
        description: 'Call about fall install',
      },
    })
    const upcoming = baseEstimate({
      id: 'est-2',
      extendedFollowUp: {
        category: 'Maintenance',
        inquireDate: '2029-07-01',
        description: 'Wash and re-oil',
      },
    })
    expect(isExtendedFollowUpDue(due, now)).toBe(true)
    expect(isExtendedFollowUpDue(upcoming, now)).toBe(false)
    expect(listDueExtendedFollowUps([due, upcoming], now)).toHaveLength(1)
    expect(listUpcomingExtendedFollowUps([due, upcoming], now)).toHaveLength(1)
  })

  it('hides extended follow-up after mark inquired', () => {
    const now = new Date(2026, 9, 5)
    const done = baseEstimate({
      extendedFollowUp: {
        category: 'Deferred bid',
        inquireDate: '2026-10-01',
        description: 'Next year maybe',
        completedAt: new Date(2026, 9, 2).getTime(),
      },
    })
    expect(isExtendedFollowUpDue(done, now)).toBe(false)
  })
})

describe('reminders', () => {
  it('adds starting_soon for accepted jobs', () => {
    const now = new Date(2026, 6, 20)
    const job = baseEstimate({
      status: 'accepted',
      dates: {
        estimateDate: '2026-07-01',
        startDate: '2026-07-22',
        completionDate: '2026-07-24',
      },
    })
    const kinds = remindersForEstimate(job, now).map((r) => r.kind)
    expect(kinds).toContain('starting_soon')
  })

  it('lists finished jobs by completion date', () => {
    const now = new Date(2026, 6, 20)
    const done = baseEstimate({
      id: 'done',
      status: 'accepted',
      dates: {
        estimateDate: '2026-06-01',
        startDate: '2026-07-01',
        completionDate: '2026-07-10',
      },
    })
    const markedDone = baseEstimate({
      id: 'marked',
      status: 'done',
      dates: {
        estimateDate: '2026-05-01',
        startDate: '2026-06-01',
        completionDate: '2026-06-15',
      },
    })
    const open = baseEstimate({
      id: 'open',
      status: 'accepted',
      dates: {
        estimateDate: '2026-07-01',
        startDate: '2026-07-15',
        completionDate: '2026-07-25',
      },
    })
    expect(isFinishedJob(done, now)).toBe(true)
    expect(isFinishedJob(markedDone, now)).toBe(true)
    expect(isFinishedJob(open, now)).toBe(false)
    expect(
      listFinishedJobs([open, done, markedDone], now).map((e) => e.id),
    ).toEqual(['done', 'marked'])
  })
})

describe('ics', () => {
  it('builds an all-day VEVENT', () => {
    const ics = buildJobIcs(
      baseEstimate({
        dates: {
          estimateDate: '2026-07-01',
          startDate: '2026-07-22',
          completionDate: '2026-07-24',
        },
      }),
    )
    expect(ics).toContain('BEGIN:VEVENT')
    expect(ics).toContain('DTSTART;VALUE=DATE:20260722')
    expect(ics).toContain('DTEND;VALUE=DATE:20260725')
    expect(ics).toContain('Alice Smith')
  })

  it('returns null without start date', () => {
    expect(buildJobIcs(baseEstimate())).toBeNull()
  })
})

describe('schedule', () => {
  it('lists jobs with start dates sorted', () => {
    const jobs = listScheduledJobs([
      baseEstimate({
        id: 'later',
        dates: {
          estimateDate: '2026-07-01',
          startDate: '2026-08-01',
          completionDate: '',
        },
      }),
      baseEstimate({
        id: 'sooner',
        dates: {
          estimateDate: '2026-07-01',
          startDate: '2026-07-15',
          completionDate: '2026-07-16',
        },
      }),
    ])
    expect(jobs.map((j) => j.estimate.id)).toEqual(['sooner', 'later'])
  })

  it('filters year overlap', () => {
    const jobs = listScheduledJobs(
      [
        baseEstimate({
          id: 'in',
          dates: {
            estimateDate: '2026-07-01',
            startDate: '2026-07-21',
            completionDate: '2026-07-23',
          },
        }),
        baseEstimate({
          id: 'out',
          dates: {
            estimateDate: '2025-07-01',
            startDate: '2025-08-01',
            completionDate: '',
          },
        }),
      ],
      { yearKey: '2026' },
    )
    expect(jobs.map((j) => j.estimate.id)).toEqual(['in'])
  })
})

describe('csvExport', () => {
  it('exports header and row', () => {
    const csv = estimatesToCsv([baseEstimate()])
    expect(csv.split('\r\n')[0]).toContain('customer')
    expect(csv).toContain('Alice Smith')
  })

  it('builds monthly summary', () => {
    const summaries = buildMonthlySummaries([
      baseEstimate({
        status: 'accepted',
        dates: {
          estimateDate: '2026-07-05',
          startDate: '',
          completionDate: '',
        },
        lineItems: [
          {
            id: 'li',
            category: 'Sand',
            description: '',
            bidDescription: 'Sand',
            hours: 10,
            hoursPer1000SqFt: 0,
            autoHours: false,
            hoursPerStair: 0,
            autoStairHours: false,
            hourlyRate: 75,
            materials: 0,
            materialsPerSqFt: 0,
            autoMaterials: false,
          },
        ],
      }),
      baseEstimate({
        id: 'est-2',
        status: 'declined',
        dates: {
          estimateDate: '2026-07-08',
          startDate: '',
          completionDate: '',
        },
      }),
    ])
    const july = summaries.find((s) => s.monthKey === '2026-07')
    expect(july?.accepted).toBe(1)
    expect(july?.declined).toBe(1)
    expect(july?.winRate).toBe(0.5)
    expect(july?.acceptedRevenue).toBe(750)
  })
})

describe('materialsPull', () => {
  it('groups by supplier', () => {
    const sheet = buildMaterialsPullSheet(
      baseEstimate({
        materials: [
          {
            id: 'm1',
            materialId: 'cat-1',
            name: 'LOBA 2K',
            category: 'finish',
            unit: 'gal',
            unitPrice: 100,
            coverageSqFt: 500,
            coats: 1,
            widthIn: 0,
            supplier: 'LOBA',
            autoQuantity: true,
            quantity: 0,
          },
          {
            id: 'm2',
            materialId: 'cat-2',
            name: 'Tape',
            category: 'other',
            unit: 'roll',
            unitPrice: 5,
            coverageSqFt: 0,
            coats: 1,
            widthIn: 0,
            supplier: 'Hardware',
            autoQuantity: false,
            quantity: 3,
          },
        ],
      }),
    )
    expect(sheet.groups.map((g) => g.supplier)).toEqual(['Hardware', 'LOBA'])
    expect(sheet.groups[0].lines[0].quantity).toBe(3)
  })
})
