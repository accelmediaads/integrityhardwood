import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  defaultShopPasswords,
  roleForPassword,
  validateShopPasswords,
  type AuthRole,
  type ShopPasswords,
} from '../services/auth'

interface AuthState extends ShopPasswords {
  role: AuthRole | null
  login: (password: string) => boolean
  logout: () => void
  setShopPasswords: (
    passwords: ShopPasswords,
  ) => { ok: true } | { ok: false; error: string }
  isOwner: () => boolean
}

const defaults = defaultShopPasswords()

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      role: null,
      ownerPassword: defaults.ownerPassword,
      employeePassword: defaults.employeePassword,
      login: (password) => {
        const { ownerPassword, employeePassword } = get()
        const role = roleForPassword(password, {
          ownerPassword,
          employeePassword,
        })
        if (!role) return false
        set({ role })
        return true
      },
      logout: () => set({ role: null }),
      setShopPasswords: (passwords) => {
        const next: ShopPasswords = {
          ownerPassword: passwords.ownerPassword.trim(),
          employeePassword: passwords.employeePassword.trim(),
        }
        const error = validateShopPasswords(next)
        if (error) return { ok: false, error }
        set(next)
        return { ok: true }
      },
      isOwner: () => get().role === 'owner',
    }),
    {
      name: 'hw-estimator-auth',
      // Older sessions may only have `role` — fill passwords from defaults.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AuthState>
        return {
          ...current,
          ...p,
          ownerPassword:
            typeof p.ownerPassword === 'string' && p.ownerPassword.trim()
              ? p.ownerPassword
              : current.ownerPassword,
          employeePassword:
            typeof p.employeePassword === 'string' && p.employeePassword.trim()
              ? p.employeePassword
              : current.employeePassword,
          role: p.role === 'owner' || p.role === 'employee' ? p.role : null,
        }
      },
    },
  ),
)
