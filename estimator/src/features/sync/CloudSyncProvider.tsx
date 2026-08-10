import type { ReactNode } from 'react'
import { useCloudSync } from '../../hooks/useCloudSync'

/** Runs automatic shop sync for the whole app tree. */
export function CloudSyncProvider({ children }: { children: ReactNode }) {
  useCloudSync()
  return children
}
