import type { BidLineTemplate } from '../types/settings'
import { SHOP_BID_LINES } from './shopSnapshot/bidLines'

export function buildDefaultBidLines(): BidLineTemplate[] {
  return SHOP_BID_LINES.map((line) => ({ ...line }))
}
