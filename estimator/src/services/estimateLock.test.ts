import { describe, expect, it } from 'vitest'
import type { Estimate } from '../types/estimate'
import {
  isEstimateLocked,
  isLockedEditAllowed,
} from './estimateLock'

function stubEstimate(status: Estimate['status']): Estimate {
  return { status } as Estimate
}

describe('estimateLock', () => {
  it('locks only done jobs', () => {
    expect(isEstimateLocked(stubEstimate('done'))).toBe(true)
    expect(isEstimateLocked(stubEstimate('accepted'))).toBe(false)
    expect(isEstimateLocked(stubEstimate('draft'))).toBe(false)
  })

  it('allows follow-up and future notes while locked', () => {
    const done = stubEstimate('done')
    expect(
      isLockedEditAllowed(done, { futureNotes: 'Check west wall' }),
    ).toBe(true)
    expect(
      isLockedEditAllowed(done, {
        extendedFollowUp: {
          category: 'Maintenance',
          inquireDate: '2029-01-01',
          description: 'Re-oil',
        },
      }),
    ).toBe(true)
    expect(isLockedEditAllowed(done, { files: [] })).toBe(true)
  })

  it('blocks pricing/scope edits while locked', () => {
    const done = stubEstimate('done')
    expect(isLockedEditAllowed(done, { taxRate: 0.1 })).toBe(false)
    expect(
      isLockedEditAllowed(done, {
        customer: {
          name: 'X',
          address: '',
          city: '',
          state: '',
          zip: '',
          phone: '',
          email: '',
        },
      }),
    ).toBe(false)
  })

  it('allows unlocking by changing status', () => {
    const done = stubEstimate('done')
    expect(isLockedEditAllowed(done, { status: 'accepted' })).toBe(true)
  })
})
