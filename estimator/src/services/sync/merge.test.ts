import { describe, expect, it } from 'vitest'
import type { Estimate } from '../../types/estimate'
import { mergeEstimates, mergeSnapshots } from './merge'
import type { CloudSnapshot } from './types'

function estimate(id: string, updatedAt: number, syncVersion = 1): Estimate {
  return { id, updatedAt, syncVersion } as Estimate
}

function snap(
  partial: Partial<CloudSnapshot> & Pick<CloudSnapshot, 'settings'>,
): CloudSnapshot {
  return {
    revision: 1,
    savedAt: 0,
    settingsUpdatedAt: 0,
    estimates: [],
    ...partial,
  }
}

describe('mergeEstimates', () => {
  it('keeps the newer copy of each estimate by updatedAt', () => {
    const local = [estimate('a', 100), estimate('b', 200)]
    const remote = [estimate('a', 300), estimate('c', 150)]
    const merged = mergeEstimates(local, remote)
    expect(merged.estimates.map((e) => e.id).sort()).toEqual(['a', 'b', 'c'])
    expect(merged.estimates.find((e) => e.id === 'a')?.updatedAt).toBe(300)
  })

  it('uses syncVersion when updatedAt is tied', () => {
    const local = [estimate('a', 100, 1)]
    const remote = [estimate('a', 100, 4)]
    const merged = mergeEstimates(local, remote)
    expect(merged.estimates.find((e) => e.id === 'a')?.syncVersion).toBe(4)
  })

  it('applies tombstones unless the estimate was edited later', () => {
    const local = [estimate('keep', 100), estimate('gone', 200)]
    const remote = [estimate('keep', 100)]
    const merged = mergeEstimates(local, remote, {}, { gone: 300 })
    expect(merged.estimates.map((e) => e.id)).toEqual(['keep'])
    expect(merged.deletedEstimates).toEqual({ gone: 300 })
  })
})

describe('mergeSnapshots', () => {
  it('merges jobs and picks newer settings and roles by timestamp', () => {
    const local = snap({
      savedAt: 1000,
      settingsUpdatedAt: 1000,
      rolesUpdatedAt: 5000,
      estimates: [estimate('a', 100)],
      settings: { company: { name: 'Local Co' } } as CloudSnapshot['settings'],
      roles: [{ id: 'admin', name: 'Admin', password: 'a', permissions: [] }],
    })
    const remote = snap({
      savedAt: 2000,
      settingsUpdatedAt: 2000,
      rolesUpdatedAt: 1000,
      estimates: [estimate('a', 300), estimate('b', 150)],
      settings: { company: { name: 'Remote Co' } } as CloudSnapshot['settings'],
      roles: [{ id: 'admin', name: 'Admin', password: 'b', permissions: [] }],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.estimates.map((e) => e.id).sort()).toEqual(['a', 'b'])
    expect(merged?.settings.company.name).toBe('Remote Co')
    expect(merged?.roles?.[0]?.password).toBe('a')
  })
})
