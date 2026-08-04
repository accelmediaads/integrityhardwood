export type AuthRole = 'owner' | 'employee'

export type ShopPasswords = {
  ownerPassword: string
  employeePassword: string
}

/** Build-time defaults — used until changed in Sync & Backup. */
export function defaultShopPasswords(): ShopPasswords {
  const owner =
    (import.meta.env.VITE_OWNER_PASSWORD as string | undefined)?.trim() ||
    'owner'
  const employee =
    (import.meta.env.VITE_EMPLOYEE_PASSWORD as string | undefined)?.trim() ||
    'crew'
  return { ownerPassword: owner, employeePassword: employee }
}

/** Match a password to a role. Owner wins if both were set the same by mistake. */
export function roleForPassword(
  password: string,
  passwords: ShopPasswords,
): AuthRole | null {
  const trimmed = password.trim()
  if (!trimmed) return null
  if (trimmed === passwords.ownerPassword) return 'owner'
  if (trimmed === passwords.employeePassword) return 'employee'
  return null
}

export function validateShopPasswords(
  passwords: ShopPasswords,
): string | null {
  const owner = passwords.ownerPassword.trim()
  const employee = passwords.employeePassword.trim()
  if (!owner || !employee) return 'Both passwords are required.'
  if (owner.length < 4 || employee.length < 4) {
    return 'Each password must be at least 4 characters.'
  }
  if (owner === employee) {
    return 'Owner and employee passwords must be different.'
  }
  return null
}

export function roleLabel(role: AuthRole): string {
  return role === 'owner' ? 'Owner' : 'Employee'
}
