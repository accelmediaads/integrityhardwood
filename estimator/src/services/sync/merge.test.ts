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

  it('does not resurrect a locally deleted estimate from the remote copy', () => {
    const local = [estimate('keep', 100)]
    const remote = [estimate('keep', 100), estimate('gone', 200)]
    const merged = mergeEstimates(local, remote, { gone: 300 }, {})
    expect(merged.estimates.map((e) => e.id)).toEqual(['keep'])
    expect(merged.deletedEstimates).toEqual({ gone: 300 })
  })

  it('applies remote tombstones to local estimates', () => {
    const local = [estimate('keep', 100), estimate('gone', 200)]
    const remote = [estimate('keep', 100)]
    const merged = mergeEstimates(local, remote, {}, { gone: 300 })
    expect(merged.estimates.map((e) => e.id)).toEqual(['keep'])
  })

  it('keeps an estimate edited after it was deleted elsewhere', () => {
    const local = [estimate('revived', 500)]
    const remote: Estimate[] = []
    const merged = mergeEstimates(local, remote, {}, { revived: 300 })
    expect(merged.estimates.map((e) => e.id)).toEqual(['revived'])
    expect(merged.deletedEstimates).toEqual({})
  })
})

describe('mergeSnapshots', () => {
  it('keeps cloud settings for a jobs-only device', () => {
    const local = snap({
      savedAt: 9000,
      settingsUpdatedAt: 9000,
      sourceDeviceId: 'tablet',
      settings: {
        company: { name: 'Tablet settings' },
        categories: [{ id: 'c1', name: 'Tablet category' }],
      } as CloudSnapshot['settings'],
    })
    const remote = snap({
      savedAt: 100,
      settingsUpdatedAt: 5000,
      sourceDeviceId: 'shop-pc',
      settingsAuthorityId: 'shop-pc',
      settings: {
        company: { name: 'Shop PC' },
        categories: [
          { id: 'c1', name: 'bm rough' },
          { id: 'c2', name: 'sand' },
        ],
      } as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.settings.company.name).toBe('Shop PC')
    expect(merged?.settings.categories.map((c) => c.name)).toEqual([
      'bm rough',
      'sand',
    ])
    expect(merged?.settingsUpdatedAt).toBe(5000)
    expect(merged?.settingsAuthorityId).toBe('shop-pc')
  })

  it('allows the designated standard device to publish settings', () => {
    const local = snap({
      savedAt: 500,
      settingsUpdatedAt: 500,
      sourceDeviceId: 'shop-pc',
      settingsAuthorityId: 'shop-pc',
      settings: { company: { name: 'Local Co' } } as CloudSnapshot['settings'],
    })
    const remote = snap({
      savedAt: 100,
      settingsUpdatedAt: 100,
      settingsAuthorityId: 'old-device',
      settings: { company: { name: 'Remote Co' } } as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.settings.company.name).toBe('Local Co')
    expect(merged?.settingsUpdatedAt).toBe(500)
    expect(merged?.settingsAuthorityId).toBe('shop-pc')
  })

  it('demotes a stale standard when another device claimed the role later', () => {
    const local = snap({
      sourceDeviceId: 'old-pc',
      settingsAuthorityId: 'old-pc',
      settingsAuthorityClaimedAt: 1000,
      settings: { company: { name: 'Old PC' } } as CloudSnapshot['settings'],
    })
    const remote = snap({
      settingsAuthorityId: 'new-pc',
      settingsAuthorityClaimedAt: 2000,
      settings: { company: { name: 'New PC' } } as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.settings.company.name).toBe('New PC')
    expect(merged?.settingsAuthorityId).toBe('new-pc')
    expect(merged?.settingsAuthorityClaimedAt).toBe(2000)
  })

  it('keeps the newer standard claim over an older remote authority', () => {
    const local = snap({
      sourceDeviceId: 'new-pc',
      settingsAuthorityId: 'new-pc',
      settingsAuthorityClaimedAt: 2000,
      settings: { company: { name: 'New PC' } } as CloudSnapshot['settings'],
    })
    const remote = snap({
      settingsAuthorityId: 'old-pc',
      settingsAuthorityClaimedAt: 1000,
      settings: { company: { name: 'Old PC' } } as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.settings.company.name).toBe('New PC')
    expect(merged?.settingsAuthorityId).toBe('new-pc')
    expect(merged?.settingsAuthorityClaimedAt).toBe(2000)
  })

  it('lets an explicit standard win over a legacy claim without a timestamp', () => {
    const local = snap({
      sourceDeviceId: 'shop-pc',
      settingsAuthorityId: 'shop-pc',
      settingsAuthorityClaimedAt: 3000,
      settings: { company: { name: 'Shop PC' } } as CloudSnapshot['settings'],
    })
    const remote = snap({
      settingsAuthorityId: 'legacy-device',
      settings: { company: { name: 'Legacy' } } as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.settings.company.name).toBe('Shop PC')
    expect(merged?.settingsAuthorityId).toBe('shop-pc')
  })

  it('drops a deleted job from the merged snapshot', () => {
    const local = snap({
      sourceDeviceId: 'tablet',
      estimates: [estimate('keep', 100)],
      deletedEstimates: { 'deleted-job': 400 },
      settings: {} as CloudSnapshot['settings'],
    })
    const remote = snap({
      estimates: [estimate('keep', 100), estimate('deleted-job', 200)],
      settings: {} as CloudSnapshot['settings'],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged?.estimates.map((e) => e.id)).toEqual(['keep'])
    expect(merged?.deletedEstimates).toEqual({ 'deleted-job': 400 })
  })

  it('merges new jobs while preserving cloud-standard settings', () => {
    const local = snap({
      sourceDeviceId: 'tablet',
      estimates: [estimate('new-tablet-job', 300)],
      settings: {
        company: { name: 'Tablet local' },
      } as CloudSnapshot['settings'],
    })
    const remote = snap({
      settingsAuthorityId: 'shop-pc',
      estimates: [estimate('existing-shop-job', 200)],
      settings: {
        company: { name: 'Cloud standard' },
      } as CloudSnapshot['settings'],
    })

    const merged = mergeSnapshots(local, remote)
    expect(merged?.estimates.map((e) => e.id).sort()).toEqual([
      'existing-shop-job',
      'new-tablet-job',
    ])
    expect(merged?.settings.company.name).toBe('Cloud standard')
  })
})
