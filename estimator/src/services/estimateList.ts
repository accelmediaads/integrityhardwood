import type { Estimate, EstimateStatus } from '../types/estimate'
import { computeTotals } from './calc'

export type EstimateSortKey =
  | 'customer'
  | 'estimateDate'
  | 'status'
  | 'total'
  | 'updatedAt'

export type SortDir = 'asc' | 'desc'

export interface EstimateListFilters {
  query: string
  status: EstimateStatus | 'all'
  sortKey: EstimateSortKey
  sortDir: SortDir
}

export const DEFAULT_LIST_FILTERS: EstimateListFilters = {
  query: '',
  status: 'all',
  sortKey: 'updatedAt',
  sortDir: 'desc',
}

function customerHaystack(estimate: Estimate): string {
  const c = estimate.customer
  return [c.name, c.city, c.state, c.address, c.phone, c.email, estimate.job.jobType]
    .join(' ')
    .toLowerCase()
}

export function filterAndSortEstimates(
  estimates: Estimate[],
  filters: EstimateListFilters,
): Estimate[] {
  const q = filters.query.trim().toLowerCase()
  let list = estimates
  if (filters.status !== 'all') {
    list = list.filter((e) => e.status === filters.status)
  }
  if (q) {
    list = list.filter((e) => customerHaystack(e).includes(q))
  }

  const dir = filters.sortDir === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    switch (filters.sortKey) {
      case 'customer': {
        const an = (a.customer.name || '').toLowerCase()
        const bn = (b.customer.name || '').toLowerCase()
        return an.localeCompare(bn) * dir
      }
      case 'estimateDate': {
        const ad = a.dates.estimateDate || ''
        const bd = b.dates.estimateDate || ''
        return ad.localeCompare(bd) * dir
      }
      case 'status':
        return a.status.localeCompare(b.status) * dir
      case 'total': {
        const at = computeTotals(a).grandTotal
        const bt = computeTotals(b).grandTotal
        return (at - bt) * dir
      }
      case 'updatedAt':
      default:
        return (a.updatedAt - b.updatedAt) * dir
    }
  })
}
