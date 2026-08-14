import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { Estimate } from '../types/estimate'
import type { Settings } from '../types/settings'
import {
  BACKUP_FORMAT,
  buildArchiveHtml,
  buildBackup,
  listArchiveJobs,
  parseBackupJson,
  restoreFromBackup,
  stripAttachmentsFromEstimates,
} from './backup'
import { monthRange, yearRange } from './reportPeriod'

const applySnapshotMock = vi.hoisted(() => vi.fn())
const pushLocalMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const fetchRemoteQuietMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue(null),
)

const sampleEstimates = [
  {
    id: 'a',
    status: 'done',
    customer: {
      name: 'Ada',
      address: '1 Main',
      city: 'Portland',
      state: 'OR',
      zip: '97201',
      phone: '',
      email: '',
    },
    dates: {
      estimateDate: '2026-03-15',
      startDate: '2026-03-20',
      completionDate: '2026-03-25',
    },
    job: {
      jobType: 'Refinish',
      squareFeet: 800,
      floorType: 'Oak',
      description: 'Main floor',
      notes: 'Site note',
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
    photos: [
      {
        id: 'p1',
        name: 'before.jpg',
        mimeType: 'image/jpeg',
        dataUrl: 'data:image/jpeg;base64,aaa',
        addedAt: 1,
      },
    ],
    files: [
      {
        id: 'f1',
        name: 'plan.pdf',
        mimeType: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,bbb',
        addedAt: 1,
      },
    ],
    futureNotes: 'Call in 3 years',
    createdAt: 1,
    updatedAt: 1,
    syncVersion: 1,
  },
  {
    id: 'b',
    status: 'draft',
    customer: {
      name: 'Bob',
      address: '',
      city: '',
      state: '',
      zip: '',
      phone: '',
      email: '',
    },
    dates: {
      estimateDate: '2025-11-01',
      startDate: '',
      completionDate: '',
    },
    job: {
      jobType: 'Install',
      squareFeet: 0,
      floorType: '',
      description: '',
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
    createdAt: 1,
    updatedAt: 1,
    syncVersion: 1,
  },
] as Estimate[]

const sampleSnapshot = {
  revision: 1,
  savedAt: 1000,
  estimates: sampleEstimates,
  settings: { company: { name: 'Test Co' } } as Settings,
}

vi.mock('../store/useEstimatesStore', () => ({
  useEstimatesStore: {
    getState: () => ({ estimates: [], deletedEstimates: {} }),
  },
}))

vi.mock('./sync/api', () => ({
  fetchRemoteSnapshotQuiet: fetchRemoteQuietMock,
  pushLocalSnapshotAuthoritative: pushLocalMock,
  captureSnapshot: () => sampleSnapshot,
  applySnapshot: applySnapshotMock,
}))

vi.mock('./snapshot', () => ({
  captureSnapshot: () => sampleSnapshot,
  applySnapshot: applySnapshotMock,
}))

describe('backup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pushLocalMock.mockResolvedValue(undefined)
    fetchRemoteQuietMock.mockResolvedValue(null)
  })

  it('builds a tagged backup snapshot', () => {
    const backup = buildBackup()
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.snapshot.estimates).toHaveLength(2)
    expect(backup.lite).toBeUndefined()
    expect(backup.snapshot.estimates[0].files[0].dataUrl).toContain('data:')
  })

  it('strips attachment payloads for lite backup', () => {
    const backup = buildBackup({ lite: true })
    expect(backup.lite).toBe(true)
    expect(backup.snapshot.estimates[0].files[0].dataUrl).toBe('')
    expect(backup.snapshot.estimates[0].photos[0].dataUrl).toBe('')
  })

  it('parses wrapped and raw snapshot JSON', () => {
    const wrapped = buildBackup()
    const again = parseBackupJson(JSON.stringify(wrapped))
    expect(again.snapshot.estimates).toHaveLength(2)

    const raw = parseBackupJson(
      JSON.stringify({
        revision: 1,
        savedAt: 9,
        estimates: wrapped.snapshot.estimates,
        settings: wrapped.snapshot.settings,
      }),
    )
    expect(raw.snapshot.estimates).toHaveLength(2)
  })

  it('rejects unknown files', () => {
    expect(() => parseBackupJson('{"foo":1}')).toThrow(/HW Estimator/)
  })

  it('restores backup settings as a fresh local change', async () => {
    const backup = buildBackup()
    const exportedAt = 1234
    backup.snapshot.savedAt = exportedAt
    backup.snapshot.settingsUpdatedAt = exportedAt

    const beforeRestore = Date.now()
    const result = await restoreFromBackup(backup)

    expect(result.pushedToCloud).toBe(true)
    expect(applySnapshotMock).toHaveBeenCalledOnce()
    const restored = applySnapshotMock.mock.calls[0][0]
    const opts = applySnapshotMock.mock.calls[0][1]
    expect(opts).toEqual({ asLocalAuthority: true })
    expect(restored.settings).toBe(backup.snapshot.settings)
    expect(restored.savedAt).toBeGreaterThanOrEqual(beforeRestore)
    expect(restored.revision).toBe(restored.savedAt)
    expect(restored.settingsUpdatedAt).toBe(restored.savedAt)
    expect(restored.settingsUpdatedAt).toBeGreaterThan(exportedAt)
    expect(pushLocalMock).toHaveBeenCalledOnce()
  })

  it('lists archive jobs for month and year filters', () => {
    const estimates = buildBackup().snapshot.estimates
    const march = listArchiveJobs(estimates, monthRange('2026-03'))
    expect(march.map((r) => r.estimate.customer.name)).toEqual(['Ada'])

    const y2025 = listArchiveJobs(estimates, yearRange('2025'))
    expect(y2025.map((r) => r.estimate.customer.name)).toEqual(['Bob'])

    const all = listArchiveJobs(estimates, null)
    expect(all).toHaveLength(2)
  })

  it('builds printable HTML with job content', () => {
    const estimates = stripAttachmentsFromEstimates(
      buildBackup().snapshot.estimates,
    )
    const rows = listArchiveJobs(estimates, null)
    const html = buildArchiveHtml({
      companyName: 'Test Co',
      periodLabel: 'All time',
      rows,
    })
    expect(html).toContain('Ada')
    expect(html).toContain('Call in 3 years')
    expect(html).toContain('Job archive')
  })
})
