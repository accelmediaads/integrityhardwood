import type { CompanyProfile } from '../../types/settings'

/** Scalar shop defaults captured from live Integrity Hardwood settings. */
export const SHOP_META = {
  "company": {
    "name": "Integrity Hardwood",
    "address": "",
    "city": "Hayden",
    "state": "ID",
    "zip": "83835",
    "phone": "208/596-6758",
    "email": "http://www.integrity-hardwood.com/",
    "license": "",
    "logo": ""
  },
  "defaultHourlyRate": 120,
  "taxRate": 6,
  "markupRate": 0,
  "minimumCharge": 0,
  "tripFee": 0,
  "hoursPer100SqFt": 3,
  "hoursPerStair": 0.5,
  "hoursPerLanding": 2,
  "hoursPerWeave": 2.5,
  "wasteFactor": 10,
  "adhesiveWidthThresholdIn": 4,
  "jobTypes": [
    "Install, Sand and Finish",
    "Refinish",
    "Patch",
    "Clean and Re-Coat",
    "Stairs"
  ],
  "suppliers": [
    "Rustic Hardwood",
    "Festool",
    "LOBA",
    "Pallmann",
    "Bona",
    "Arboritec",
    "DuraSeal",
    "Glitsa",
    "3M",
    "Norton",
    "American Sanders",
    "Rubio Monocoat",
    "Minwax",
    "Primatech",
    "Rustic Wood Floor Supply",
    "Rustic Hardwood Supply"
  ],
  "materialCategories": [
    "finish",
    "lumber",
    "adhesive",
    "abrasive",
    "other",
    "sealer",
    "stain",
    "oil",
    "filler",
    "additive",
    "Nails",
    "equipment",
    "cleaning",
    "fastener",
    "moisture barrier",
    "vent"
  ],
  "bidTerms": "This estimate is valid for 30 days. Prices are subject to change based on unforeseen subfloor conditions discovered during the job.\n\nDust will be kept to a very minimal. Wood flooring needs to acclimate for about a week prior to installation. A � down deposit is required once flooring is delivered; balance is due upon completion.\n\nYou may want to be out of your home during the final sanding and finishing stages, as there will be chunks of time when the flooring will not be accessible."
} as {
  company: CompanyProfile
  defaultHourlyRate: number
  taxRate: number
  markupRate: number
  minimumCharge: number
  tripFee: number
  hoursPer100SqFt: number
  hoursPerStair: number
  hoursPerLanding: number
  hoursPerWeave: number
  wasteFactor: number
  adhesiveWidthThresholdIn: number
  jobTypes: string[]
  suppliers: string[]
  materialCategories: string[]
  bidTerms: string
}
