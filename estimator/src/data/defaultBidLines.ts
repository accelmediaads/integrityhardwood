import type { BidLineTemplate } from '../types/settings'

export function buildDefaultBidLines(): BidLineTemplate[] {
  return [
    {
      id: 'bltpl_labor',
      title: 'Labor',
      description: 'Sanding & refinishing',
    },
    {
      id: 'bltpl_materials',
      title: 'Materials & Supplies',
      description: '',
    },
    {
      id: 'bltpl_trip',
      title: 'Trip / Travel',
      description: '',
    },
    {
      id: 'bltpl_project_notes',
      title: 'Project notes',
      description:
        'Dust kept to a very minimal. Typical on-site process about 5–6 days. ' +
        'Flooring acclimates about a week before installation. Half deposit due ' +
        'once flooring is delivered. Customer may want to be away during final ' +
        'sanding and finishing when floors are not accessible.',
    },
  ]
}
