import { describe, expect, it } from 'vitest'
import {
  roleForPassword,
  roleLabel,
  validateShopPasswords,
} from './auth'

const defaults = {
  ownerPassword: 'owner',
  employeePassword: 'crew',
}

describe('roleForPassword', () => {
  it('maps owner and employee passwords', () => {
    expect(roleForPassword('owner', defaults)).toBe('owner')
    expect(roleForPassword('crew', defaults)).toBe('employee')
  })

  it('rejects blank and wrong passwords', () => {
    expect(roleForPassword('', defaults)).toBeNull()
    expect(roleForPassword('  ', defaults)).toBeNull()
    expect(roleForPassword('nope', defaults)).toBeNull()
  })

  it('trims input', () => {
    expect(roleForPassword(' owner ', defaults)).toBe('owner')
  })

  it('uses the provided shop passwords', () => {
    const custom = {
      ownerPassword: 'boss-secret',
      employeePassword: 'crew-secret',
    }
    expect(roleForPassword('boss-secret', custom)).toBe('owner')
    expect(roleForPassword('crew-secret', custom)).toBe('employee')
    expect(roleForPassword('owner', custom)).toBeNull()
  })
})

describe('validateShopPasswords', () => {
  it('requires distinct non-empty passwords of at least 4 chars', () => {
    expect(
      validateShopPasswords({
        ownerPassword: 'abcd',
        employeePassword: 'efgh',
      }),
    ).toBeNull()
    expect(
      validateShopPasswords({
        ownerPassword: '',
        employeePassword: 'crew',
      }),
    ).toMatch(/required/i)
    expect(
      validateShopPasswords({
        ownerPassword: 'abc',
        employeePassword: 'crew',
      }),
    ).toMatch(/at least 4/i)
    expect(
      validateShopPasswords({
        ownerPassword: 'same',
        employeePassword: 'same',
      }),
    ).toMatch(/different/i)
  })
})

describe('roleLabel', () => {
  it('labels roles for the UI', () => {
    expect(roleLabel('owner')).toBe('Owner')
    expect(roleLabel('employee')).toBe('Employee')
  })
})
