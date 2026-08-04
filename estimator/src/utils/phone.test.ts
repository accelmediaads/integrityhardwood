import { describe, expect, it } from 'vitest'
import { formatPhoneNumber, phoneDigits } from './phone'

describe('phoneDigits', () => {
  it('strips non-digits and caps at 10', () => {
    expect(phoneDigits('208/596-6758')).toBe('2085966758')
    expect(phoneDigits('20859667589999')).toBe('2085966758')
  })

  it('drops a leading US country code 1', () => {
    expect(phoneDigits('1 (208) 596-6758')).toBe('2085966758')
  })
})

describe('formatPhoneNumber', () => {
  it('formats progressively', () => {
    expect(formatPhoneNumber('')).toBe('')
    expect(formatPhoneNumber('2')).toBe('2')
    expect(formatPhoneNumber('208')).toBe('208')
    expect(formatPhoneNumber('2085')).toBe('(208) 5')
    expect(formatPhoneNumber('208596')).toBe('(208) 596')
    expect(formatPhoneNumber('2085966')).toBe('(208) 596-6')
    expect(formatPhoneNumber('2085966758')).toBe('(208) 596-6758')
  })

  it('normalizes messy input', () => {
    expect(formatPhoneNumber('208/596-6758')).toBe('(208) 596-6758')
    expect(formatPhoneNumber('+1 208.596.6758')).toBe('(208) 596-6758')
  })
})
