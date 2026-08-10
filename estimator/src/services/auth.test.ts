import { describe, expect, it } from 'vitest'
import {
  ADMIN_ROLE_ID,
  ALL_PERMISSIONS,
  canOpenEstimate,
  defaultRoles,
  normalizeAdminRole,
  roleForPassword,
  roleHasPermission,
  validateRolePassword,
  validateShopRoles,
} from './auth'

describe('defaultRoles', () => {
  it('seeds locked Admin with all permissions and limited Crew', () => {
    const roles = defaultRoles()
    const admin = roles.find((r) => r.id === ADMIN_ROLE_ID)!
    const crew = roles.find((r) => r.id === 'crew')!
    expect(admin.locked).toBe(true)
    expect(admin.permissions).toEqual(ALL_PERMISSIONS)
    expect(crew.permissions).toEqual([
      'createEstimates',
      'editDraftEstimates',
      'viewSchedule',
    ])
  })
})

describe('roleForPassword', () => {
  it('matches a unique role password', () => {
    const roles = defaultRoles()
    expect(roleForPassword(roles[0]!.password, roles)?.id).toBe(ADMIN_ROLE_ID)
    expect(roleForPassword(roles[1]!.password, roles)?.id).toBe('crew')
    expect(roleForPassword('nope', roles)).toBeNull()
  })
})

describe('normalizeAdminRole', () => {
  it('forces Admin name, lock, and full permissions', () => {
    const normalized = normalizeAdminRole({
      id: 'admin',
      name: 'Boss',
      password: 'secret',
      permissions: ['viewSchedule'],
      locked: false,
    })
    expect(normalized.name).toBe('Admin')
    expect(normalized.locked).toBe(true)
    expect(normalized.permissions).toEqual(ALL_PERMISSIONS)
  })
})

describe('validateRolePassword', () => {
  it('requires unique passwords of at least 4 chars', () => {
    const roles = defaultRoles()
    expect(validateRolePassword('abcd', roles)).toBeNull()
    expect(validateRolePassword('abc', roles)).toMatch(/at least 4/i)
    expect(
      validateRolePassword(roles[0]!.password, roles, 'crew'),
    ).toMatch(/unique/i)
  })
})

describe('validateShopRoles', () => {
  it('requires Admin', () => {
    expect(
      validateShopRoles([
        {
          id: 'crew',
          name: 'Crew',
          password: 'crew1',
          permissions: [],
        },
      ]),
    ).toMatch(/Admin/i)
  })
})

describe('roleHasPermission / canOpenEstimate', () => {
  it('gives Admin every permission', () => {
    const admin = defaultRoles()[0]!
    expect(roleHasPermission(admin, 'deleteJobs')).toBe(true)
    expect(roleHasPermission(admin, 'manageRoles')).toBe(true)
  })

  it('lets Crew open drafts only', () => {
    const crew = defaultRoles()[1]!
    expect(canOpenEstimate(crew, { status: 'draft' })).toBe(true)
    expect(canOpenEstimate(crew, { status: 'sent' })).toBe(false)
    expect(canOpenEstimate(crew, { status: 'accepted' })).toBe(false)
  })
})
