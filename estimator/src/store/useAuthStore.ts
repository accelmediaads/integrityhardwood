import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  ADMIN_ROLE_ID,
  ASSIGNABLE_PERMISSIONS,
  canOpenEstimate,
  createRoleId,
  defaultRoles,
  normalizeAdminRole,
  roleForPassword,
  roleHasPermission,
  validateRolePassword,
  validateShopRoles,
  type Permission,
  type ShopRole,
} from '../services/auth'
import type { Estimate } from '../types/estimate'

interface AuthState {
  roles: ShopRole[]
  rolesUpdatedAt: number
  activeRoleId: string | null
  login: (password: string) => boolean
  logout: () => void
  activeRole: () => ShopRole | null
  hasPermission: (permission: Permission) => boolean
  canOpenEstimate: (estimate: Pick<Estimate, 'status'>) => boolean
  isAdmin: () => boolean
  upsertRole: (
    role: Omit<ShopRole, 'id'> & { id?: string },
  ) => { ok: true; role: ShopRole } | { ok: false; error: string }
  deleteRole: (roleId: string) => { ok: true } | { ok: false; error: string }
  setAdminPassword: (
    password: string,
  ) => { ok: true } | { ok: false; error: string }
}

function ensureRoles(roles: ShopRole[] | undefined): ShopRole[] {
  const defaults = defaultRoles()
  if (!roles?.length) return defaults

  const byId = new Map(roles.map((r) => [r.id, r]))
  const adminRaw = byId.get(ADMIN_ROLE_ID)
  const admin = normalizeAdminRole(
    adminRaw ?? defaults.find((r) => r.id === ADMIN_ROLE_ID)!,
  )
  byId.set(ADMIN_ROLE_ID, admin)

  const rest = [...byId.values()]
    .filter((r) => r.id !== ADMIN_ROLE_ID)
    .map((r) => ({
      ...r,
      name: r.name.trim() || 'Role',
      password: r.password.trim(),
      locked: false,
      permissions: (r.permissions ?? []).filter((p): p is Permission =>
        ASSIGNABLE_PERMISSIONS.includes(p as Permission),
      ),
    }))

  return [admin, ...rest]
}

/** Migrate legacy owner/employee password fields into roles. */
function migrateLegacyAuth(persisted: Record<string, unknown>): ShopRole[] {
  const existing = persisted.roles
  if (Array.isArray(existing) && existing.length > 0) {
    return ensureRoles(existing as ShopRole[])
  }

  const defaults = defaultRoles()
  const ownerPassword =
    typeof persisted.ownerPassword === 'string'
      ? persisted.ownerPassword.trim()
      : ''
  const employeePassword =
    typeof persisted.employeePassword === 'string'
      ? persisted.employeePassword.trim()
      : ''

  const adminPw =
    ownerPassword && ownerPassword !== 'owner'
      ? ownerPassword
      : defaults[0]!.password
  const crewPw =
    employeePassword && employeePassword !== 'crew'
      ? employeePassword
      : defaults[1]!.password

  return ensureRoles([
    { ...defaults[0]!, password: adminPw },
    {
      ...defaults[1]!,
      password: crewPw === adminPw ? `${crewPw}-crew` : crewPw,
    },
  ])
}

function touchRoles(
  patch: Partial<Pick<AuthState, 'roles' | 'activeRoleId'>>,
): Partial<AuthState> {
  return { ...patch, rolesUpdatedAt: Date.now() }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      roles: defaultRoles(),
      rolesUpdatedAt: 0,
      activeRoleId: null,
      login: (password) => {
        const role = roleForPassword(password, get().roles)
        if (!role) return false
        set({ activeRoleId: role.id })
        return true
      },
      logout: () => set({ activeRoleId: null }),
      activeRole: () => {
        const { roles, activeRoleId } = get()
        return roles.find((r) => r.id === activeRoleId) ?? null
      },
      hasPermission: (permission) =>
        roleHasPermission(get().activeRole(), permission),
      canOpenEstimate: (estimate) =>
        canOpenEstimate(get().activeRole(), estimate),
      isAdmin: () => get().activeRoleId === ADMIN_ROLE_ID,
      setAdminPassword: (password) => {
        const roles = get().roles
        const error = validateRolePassword(password, roles, ADMIN_ROLE_ID)
        if (error) return { ok: false, error }
        set(
          touchRoles({
            roles: roles.map((r) =>
              r.id === ADMIN_ROLE_ID
                ? normalizeAdminRole({ ...r, password: password.trim() })
                : r,
            ),
          }),
        )
        return { ok: true }
      },
      upsertRole: (input) => {
        const roles = get().roles
        const isNew = !input.id
        const id = input.id ?? createRoleId()

        if (id === ADMIN_ROLE_ID) {
          return {
            ok: false,
            error: 'Use the Admin password field to change the Admin login.',
          }
        }

        const name = input.name.trim()
        if (!name) return { ok: false, error: 'Role name is required.' }

        const password = input.password.trim()
        const pwError = validateRolePassword(password, roles, id)
        if (pwError) return { ok: false, error: pwError }

        const permissions = (input.permissions ?? []).filter((p) =>
          ASSIGNABLE_PERMISSIONS.includes(p),
        )

        const nextRole: ShopRole = {
          id,
          name,
          password,
          permissions,
          locked: false,
        }

        const nextRoles = isNew
          ? [...roles, nextRole]
          : roles.map((r) => (r.id === id ? nextRole : r))

        const error = validateShopRoles(ensureRoles(nextRoles))
        if (error) return { ok: false, error }

        set(touchRoles({ roles: ensureRoles(nextRoles) }))
        return { ok: true, role: nextRole }
      },
      deleteRole: (roleId) => {
        if (roleId === ADMIN_ROLE_ID) {
          return { ok: false, error: 'The Admin role cannot be deleted.' }
        }
        const roles = get().roles.filter((r) => r.id !== roleId)
        if (roles.length === get().roles.length) {
          return { ok: false, error: 'Role not found.' }
        }
        set(
          touchRoles({
            roles: ensureRoles(roles),
            activeRoleId:
              get().activeRoleId === roleId ? null : get().activeRoleId,
          }),
        )
        return { ok: true }
      },
    }),
    {
      name: 'hw-estimator-auth',
      version: 3,
      migrate: (persisted) => {
        const p = (persisted ?? {}) as Record<string, unknown>
        const roles = migrateLegacyAuth(p)
        let activeRoleId: string | null = null
        if (typeof p.activeRoleId === 'string') {
          activeRoleId = roles.some((r) => r.id === p.activeRoleId)
            ? p.activeRoleId
            : null
        } else if (p.role === 'owner') {
          activeRoleId = ADMIN_ROLE_ID
        } else if (p.role === 'employee') {
          activeRoleId =
            roles.find((r) => r.id !== ADMIN_ROLE_ID)?.id ?? null
        }
        return {
          roles,
          activeRoleId,
          rolesUpdatedAt:
            typeof p.rolesUpdatedAt === 'number' ? p.rolesUpdatedAt : 0,
        } as AuthState
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AuthState> &
          Record<string, unknown>
        const roles = migrateLegacyAuth(p as Record<string, unknown>)
        let activeRoleId: string | null = null
        if (
          typeof p.activeRoleId === 'string' &&
          roles.some((r) => r.id === p.activeRoleId)
        ) {
          activeRoleId = p.activeRoleId
        }
        return {
          ...current,
          roles,
          activeRoleId,
          rolesUpdatedAt:
            typeof p.rolesUpdatedAt === 'number' ? p.rolesUpdatedAt : 0,
        }
      },
    },
  ),
)

export type { Permission, ShopRole }
export { ASSIGNABLE_PERMISSIONS }
