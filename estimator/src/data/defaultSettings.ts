import type { Settings } from '../types/settings'
import { buildDefaultAcceptanceDefaults } from '../services/acceptanceForm'
import { buildDefaultCategories } from './defaultCategories'
import { buildDefaultBidLines } from './defaultBidLines'
import { buildDefaultJobTypeProfiles } from './defaultJobTypeProfiles'
import { ensurePatchInstallCategory } from '../services/patchInstall'
import { buildDefaultFinishSystemBundles } from './defaultFinishSystems'
import {
  buildDefaultMaterials,
  FESTOOL_SUPPLIER,
  LOBA_CATEGORIES,
  LOBA_SUPPLIER,
  PALLMANN_SUPPLIER,
  RUSTIC_CATEGORIES,
  RUSTIC_SUPPLIERS,
  CATALOG_SUPPLIER,
} from './defaultMaterials'

export function buildDefaultSettings(): Settings {
  const categories = ensurePatchInstallCategory(buildDefaultCategories())
  const materialCatalog = buildDefaultMaterials()
  const jobTypes = [
    'Install',
    'Refinish',
    'Refinish Plus Install',
    'Clear Recoat',
    'Patch',
    'Stairs',
  ]

  return {
    company: {
      name: 'Integrity Hardwood',
      address: '',
      city: '',
      state: '',
      zip: '',
      phone: '',
      email: '',
      license: '',
      logo: '',
    },
    defaultHourlyRate: 75,
    taxRate: 0,
    markupRate: 0,
    minimumCharge: 0,
    tripFee: 0,
    hoursPer100SqFt: 3,
    hoursPerStair: 0.25,
    hoursPerLanding: 0.5,
    jobTypes,
    jobTypeProfiles: buildDefaultJobTypeProfiles(
      jobTypes,
      categories,
      materialCatalog,
    ),
    hoursPerWeave: 2.5,
    suppliers: [
      CATALOG_SUPPLIER,
      LOBA_SUPPLIER,
      PALLMANN_SUPPLIER,
      FESTOOL_SUPPLIER,
      ...RUSTIC_SUPPLIERS.filter((s) => s !== CATALOG_SUPPLIER),
    ],
    materialCategories: [
      'finish',
      ...LOBA_CATEGORIES,
      'lumber',
      'adhesive',
      'abrasive',
      ...RUSTIC_CATEGORIES,
      'other',
    ],
    materialCatalog,
    finishSystemBundles: buildDefaultFinishSystemBundles(),
    wasteFactor: 10,
    adhesiveWidthThresholdIn: 4,
    categories,
    bidTerms:
      'This estimate is valid for 30 days. Prices are subject to change based on ' +
      'unforeseen subfloor conditions discovered during the job.\n\n' +
      'Dust will be kept to a very minimal. This is typically about a 5–6 day ' +
      'process on site. Wood flooring needs to acclimate for about a week prior ' +
      'to installation. A ½ down deposit is required once flooring is delivered; ' +
      'balance is due upon completion.\n\n' +
      'You may want to be out of your home during the final sanding and finishing ' +
      'stages, as there will be chunks of time when the flooring will not be accessible.',
    bidLines: buildDefaultBidLines(),
    acceptanceDefaults: buildDefaultAcceptanceDefaults(),
  }
}
