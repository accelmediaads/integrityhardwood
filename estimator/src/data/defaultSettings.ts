import type { Settings } from '../types/settings'
import { buildDefaultAcceptanceDefaults } from '../services/acceptanceForm'
import { buildDefaultCategories } from './defaultCategories'
import { buildDefaultBidLines } from './defaultBidLines'
import { buildDefaultJobTypeProfiles } from './defaultJobTypeProfiles'
import { ensurePatchInstallCategory } from '../services/patchInstall'
import { buildDefaultFinishSystemBundles } from './defaultFinishSystems'
import { buildDefaultMaterials } from './defaultMaterials'
import { SHOP_JOB_TYPE_PROFILES } from './shopSnapshot/jobTypeProfiles'
import { SHOP_MATERIALS } from './shopSnapshot/materials'
import { SHOP_META } from './shopSnapshot/meta'

/** Finish-system seeds that tests / finish swaps still expect by stable id. */
const REQUIRED_FINISH_SEED_IDS = [
  'mat_wb_poly',
  'mat_ob_poly',
  'mat_sealer',
  'mat_stain',
]

export function buildDefaultSettings(): Settings {
  const categories = ensurePatchInstallCategory(buildDefaultCategories())
  const byId = new Map(SHOP_MATERIALS.map((m) => [m.id, { ...m }]))
  for (const seed of buildDefaultMaterials()) {
    if (REQUIRED_FINISH_SEED_IDS.includes(seed.id) && !byId.has(seed.id)) {
      byId.set(seed.id, { ...seed })
    }
  }
  const materialCatalog = [...byId.values()]
  const jobTypes = [...SHOP_META.jobTypes]
  const snapshotProfiles = SHOP_JOB_TYPE_PROFILES.map((p) => ({
    ...p,
    categoryIds: [...p.categoryIds],
    materialIds: [...p.materialIds],
  }))
  // Fall back to generated profiles for any job type missing from the snapshot.
  const generated = buildDefaultJobTypeProfiles(
    jobTypes,
    categories,
    materialCatalog,
  )
  const byType = new Map(snapshotProfiles.map((p) => [p.jobType, p]))
  const jobTypeProfiles = jobTypes.map((jobType) => {
    const snap = byType.get(jobType)
    if (snap) return snap
    return (
      generated.find((p) => p.jobType === jobType) ?? {
        jobType,
        categoryIds: [],
        materialIds: [],
      }
    )
  })

  return {
    company: { ...SHOP_META.company },
    defaultHourlyRate: SHOP_META.defaultHourlyRate,
    taxRate: SHOP_META.taxRate,
    markupRate: SHOP_META.markupRate,
    minimumCharge: SHOP_META.minimumCharge,
    tripFee: SHOP_META.tripFee,
    hoursPer100SqFt: SHOP_META.hoursPer100SqFt,
    hoursPerStair: SHOP_META.hoursPerStair,
    hoursPerLanding: SHOP_META.hoursPerLanding,
    jobTypes,
    jobTypeProfiles,
    hoursPerWeave: SHOP_META.hoursPerWeave,
    suppliers: [...SHOP_META.suppliers],
    materialCategories: [...SHOP_META.materialCategories],
    materialCatalog,
    finishSystemBundles: buildDefaultFinishSystemBundles(),
    wasteFactor: SHOP_META.wasteFactor,
    adhesiveWidthThresholdIn: SHOP_META.adhesiveWidthThresholdIn,
    categories,
    bidTerms: SHOP_META.bidTerms,
    bidLines: buildDefaultBidLines(),
    acceptanceDefaults: buildDefaultAcceptanceDefaults(),
  }
}
