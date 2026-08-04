import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../../store/useAuthStore'

/** Blocks employee sessions from owner-only routes (Settings). */
export function RequireOwner({ children }: { children: ReactNode }) {
  const role = useAuthStore((s) => s.role)
  if (role !== 'owner') return <Navigate to="/" replace />
  return children
}
