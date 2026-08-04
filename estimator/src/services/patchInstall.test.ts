import { describe, expect, it } from 'vitest'
import { buildDefaultSettings } from '../data/defaultSettings'
import type { Area } from '../types/estimate'
import { lineItemHours } from './calc'
import { laborPoolSqFtForItem } from './laborPools'
import {
  createPatchInstallLine,
  ensurePatchInstallCategory,
  estimateHasPatchAreas,
  isPatchInstallCategory,
  PATCH_INSTALL_CATEGORY,
  syncPatchInstallLines,
} from './patchInstall'
import { syncWorksheetAutoFields } from './estimateFactory'

function area(partial: Partial<Area> & { id: string }): Area {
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

describe('patchInstall', () => {
  const settings = buildDefaultSettings()

  it('detects nested patches', () => {
    expect(
      estimateHasPatchAreas([
        area({ id: 'living', jobType: 'Refinish' }),
        area({ id: 'p', parentId: 'living', jobType: 'Patch', length: 4, width: 5 }),
      ]),
    ).toBe(true)
    expect(
      estimateHasPatchAreas([area({ id: 'living', jobType: 'Refinish' })]),
    ).toBe(false)
  })

  it('adds Patch Install when a nested patch appears', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish', length: 10, width: 10 }),
      area({
        id: 'p',
        parentId: 'living',
        jobType: 'Patch',
        length: 4,
        width: 5,
      }),
    ]
    const next = syncPatchInstallLines([], areas, settings, 'Refinish')
    expect(next).toHaveLength(1)
    expect(isPatchInstallCategory(next[0].category)).toBe(true)
    expect(next[0].autoHours).toBe(true)
    expect(next[0].hoursPer1000SqFt).toBeGreaterThan(0)
  })

  it('removes Patch Install when patches are gone', () => {
    const line = createPatchInstallLine(settings)
    const next = syncPatchInstallLines(
      [line],
      [area({ id: 'living', jobType: 'Refinish' })],
      settings,
      'Refinish',
    )
    expect(next).toHaveLength(0)
  })

  it('sizes Patch Install hours from patch sq ft only', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish', length: 10, width: 10 }), // 100
      area({
        id: 'p',
        parentId: 'living',
        jobType: 'Patch',
        length: 4,
        width: 5,
      }), // 20
    ]
    const line = createPatchInstallLine({
      ...settings,
      categories: ensurePatchInstallCategory(settings.categories),
    })
    line.hoursPer1000SqFt = 20
    const pool = laborPoolSqFtForItem(line, areas, 'Refinish', 100)
    expect(pool).toBe(20)
    expect(lineItemHours(line, pool)).toBe(0.4) // 20 × 20 / 1000

    const synced = syncWorksheetAutoFields(
      [line],
      100,
      0,
      areas,
      'Refinish',
    )
    expect(synced[0].hours).toBe(0.4)
    expect(synced[0].category).toBe(PATCH_INSTALL_CATEGORY)
  })

  it('does not duplicate an existing Patch Install line', () => {
    const areas = [
      area({ id: 'living', parentId: undefined, jobType: 'Refinish' }),
      area({ id: 'p', parentId: 'living', length: 2, width: 2 }),
    ]
    const first = syncPatchInstallLines([], areas, settings, 'Refinish')
    const second = syncPatchInstallLines(first, areas, settings, 'Refinish')
    expect(second).toHaveLength(1)
    expect(second[0].id).toBe(first[0].id)
  })

  it('does not re-add Patch Install when the user omitted it', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish' }),
      area({ id: 'p', parentId: 'living', length: 2, width: 2 }),
    ]
    const next = syncPatchInstallLines(
      [],
      areas,
      settings,
      'Refinish',
      ['patch install'],
    )
    expect(next).toHaveLength(0)
  })

  it('does not add Patch Install when no active profile lists it', () => {
    const areas = [
      area({ id: 'living', jobType: 'Refinish' }),
      area({ id: 'p', parentId: 'living', length: 2, width: 2 }),
    ]
    const stripped = {
      ...settings,
      jobTypeProfiles: (settings.jobTypeProfiles ?? []).map((p) => ({
        ...p,
        categoryIds: p.categoryIds.filter((id) => {
          const cat = settings.categories.find((c) => c.id === id)
          return !cat || !isPatchInstallCategory(cat.name)
        }),
      })),
    }
    const next = syncPatchInstallLines([], areas, stripped, 'Refinish')
    expect(next).toHaveLength(0)
  })
})
