import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { Permission } from '../../services/auth'
import { useAuthStore } from '../../store/useAuthStore'

/** Redirects home when the signed-in role lacks the required permission. */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission
  children: ReactNode
}) {
  const allowed = useAuthStore((s) => s.hasPermission(permission))
  if (!allowed) return <Navigate to="/" replace />
  return children
}
