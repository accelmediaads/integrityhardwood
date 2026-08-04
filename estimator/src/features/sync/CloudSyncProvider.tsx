import { useCloudSync } from '../../hooks/useCloudSync'

export function CloudSyncProvider({ children }: { children: React.ReactNode }) {
  useCloudSync()
  return children
}
