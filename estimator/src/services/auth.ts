import type { Estimate } from '../types/estimate'

export const ADMIN_ROLE_ID = 'admin'
export const CREW_ROLE_ID = 'crew'

export type Permission =
  | 'manageRoles'
  | 'manageSettings'
  | 'viewReports'
  | 'deleteJobs'
  | 'changeJobStatus'
  | 'createEstimates'
  | 'editDraftEstimates'
  | 'openAllEstimates'
  | 'viewSchedule'
  | 'viewFinishedQueues'

export const ALL_PERMISSIONS: Permission[] = [
  'manageRoles',
  'manageSettings',
  'viewReports',
  'deleteJobs',
  'changeJobStatus',
  'createEstimates',
  'editDraftEstimates',
  'openAllEstimates',
  'viewSchedule',
  'viewFinishedQueues',
]

export const PERMISSION_LABELS: Record<Permission, string> = {
  manageRoles: 'Manage roles & passwords',
  manageSettings: 'Open Settings',
  viewReports: 'View reports',
  deleteJobs: 'Delete jobs',
  changeJobStatus: 'Change job status',
  createEstimates: 'Create new estimates',
  editDraftEstimates: 'Edit draft estimates',
  openAllEstimates: 'Open all estimates',
  viewSchedule: 'View schedule',
  viewFinishedQueues: 'Finished jobs & follow-ups',
}

/** Permissions other roles may be granted (manageRoles stays Admin-only). */
export const ASSIGNABLE_PERMISSIONS: Permission[] = ALL_PERMISSIONS.filter(
  (p) => p !== 'manageRoles',
)

export type ShopRole = {
  id: string
  name: string
  password: string
  permissions: Permission[]
  /** Permanent Admin: cannot delete, rename, or strip permissions. */
  locked?: boolean
}

export function defaultAdminPassword(): string {
  return (
    (import.meta.env.VITE_OWNER_PASSWORD as string | undefined)?.trim() ||
    'owner'
  )
}

export function defaultCrewPassword(): string {
  return (
    (import.meta.env.VITE_EMPLOYEE_PASSWORD as string | undefined)?.trim() ||
    'crew'
  )
}

export function defaultRoles(): ShopRole[] {
  return [
    {
      id: ADMIN_ROLE_ID,
      name: 'Admin',
      password: defaultAdminPassword(),
      permissions: [...ALL_PERMISSIONS],
      locked: true,
    },
    {
      id: CREW_ROLE_ID,
      name: 'Crew',
      password: defaultCrewPassword(),
      permissions: [
        'createEstimates',
        'editDraftEstimates',
        'viewSchedule',
      ],
    },
  ]
}

export function normalizeAdminRole(role: ShopRole): ShopRole {
  return {
    ...role,
    id: ADMIN_ROLE_ID,
    name: 'Admin',
    locked: true,
    permissions: [...ALL_PERMISSIONS],
    password: role.password.trim() || defaultAdminPassword(),
  }
}

export function roleForPassword(
  password: string,
  roles: ShopRole[],
): ShopRole | null {
  const trimmed = password.trim()
  if (!trimmed) return null
  const matches = roles.filter((r) => r.password === trimmed)
  return matches.length === 1 ? matches[0]! : null
}

export function validateRolePassword(
  password: string,
  roles: ShopRole[],
  excludeRoleId?: string,
): string | null {
  const trimmed = password.trim()
  if (!trimmed) return 'Password is required.'
  if (trimmed.length < 4) return 'Password must be at least 4 characters.'
  const clash = roles.find(
    (r) => r.id !== excludeRoleId && r.password === trimmed,
  )
  if (clash) return 'Each role must have a unique password.'
  return null
}

export function validateShopRoles(roles: ShopRole[]): string | null {
  if (!roles.some((r) => r.id === ADMIN_ROLE_ID && r.locked)) {
    return 'Admin role is required.'
  }
  const seen = new Set<string>()
  for (const role of roles) {
    const name = role.name.trim()
    if (!name) return 'Each role needs a name.'
    const pwError = validateRolePassword(role.password, roles, role.id)
    if (pwError) return pwError
    if (seen.has(role.password.trim())) {
      return 'Each role must have a unique password.'
    }
    seen.add(role.password.trim())
  }
  return null
}

export function roleHasPermission(
  role: ShopRole | null | undefined,
  permission: Permission,
): boolean {
  if (!role) return false
  if (role.id === ADMIN_ROLE_ID || role.locked) return true
  return role.permissions.includes(permission)
}

export function canOpenEstimate(
  role: ShopRole | null | undefined,
  estimate: Pick<Estimate, 'status'>,
): boolean {
  if (!role) return false
  if (roleHasPermission(role, 'openAllEstimates')) return true
  if (
    estimate.status === 'draft' &&
    roleHasPermission(role, 'editDraftEstimates')
  ) {
    return true
  }
  return false
}

export function createRoleId(): string {
  return `role-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
