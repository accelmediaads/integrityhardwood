import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  BidLineTemplate,
  CategoryDefault,
  CompanyProfile,
  JobTypeProfile,
  MaterialDef,
  Settings,
} from '../types/settings'
import { buildDefaultSettings } from '../data/defaultSettings'
import {
  buildDefaultFinishSystemBundles,
  upgradeFinishSystemBundleNames,
} from '../data/defaultFinishSystems'
import {
  buildDefaultJobTypeProfiles,
  ensureStairsJobType,
  syncJobTypeProfiles,
} from '../data/defaultJobTypeProfiles'
import {
  buildDefaultMaterials,
  buildLobaMaterials,
  buildPallmannMaterials,
  buildRusticMaterials,
  buildSandingMaterials,
  buildStairLumberParts,
  CATALOG_SUPPLIER,
  FESTOOL_SUPPLIER,
  inferFinishKind,
  LOBA_CATEGORIES,
  LOBA_SUPPLIER,
  PALLMANN_SUPPLIER,
  RUSTIC_CATEGORIES,
  RUSTIC_PRICE_OVERRIDES,
  RUSTIC_SUPPLIERS,
} from '../data/defaultMaterials'
import { createId } from '../utils/id'
import { normalizeBidLineTemplates } from '../services/bidLines'
import { normalizeAcceptanceDefaults } from '../services/acceptanceForm'
import {
  ensureStairRiseCategory,
  hasAbbreviatedCategories,
  upgradeAbbreviatedCategories,
} from '../data/defaultCategories'
import { ensurePatchInstallCategory } from '../services/patchInstall'
import { normalizeLumberMaterial } from '../services/lumber'

interface SettingsState {
  settings: Settings
  /** Wall-clock when settings were last changed locally (or applied from sync). */
  settingsUpdatedAt: number
  /** Confirm/persist settings on this device only (settings do not cloud-sync). */
  saveSettings: () => void
  updateSettings: (patch: Partial<Settings>) => void
  updateCompany: (patch: Partial<CompanyProfile>) => void
  addCategory: () => void
  updateCategory: (id: string, patch: Partial<CategoryDefault>) => void
  removeCategory: (id: string) => void
  moveCategory: (id: string, direction: -1 | 1) => void
  addMaterialDef: (overrides?: Partial<MaterialDef>) => void
  updateMaterialDef: (id: string, patch: Partial<MaterialDef>) => void
  removeMaterialDef: (id: string) => void
  updateJobTypeProfile: (
    jobType: string,
    patch: Partial<Pick<JobTypeProfile, 'categoryIds' | 'materialIds'>>,
  ) => void
  addBidLine: () => void
  updateBidLine: (id: string, patch: Partial<BidLineTemplate>) => void
  removeBidLine: (id: string) => void
  resetToDefaults: () => void
}

function touchSettings(settings: Settings): Pick<SettingsState, 'settings' | 'settingsUpdatedAt'> {
  return { settings, settingsUpdatedAt: Date.now() }
}

/**
 * Re-apply shop label upgrades after hydrate/sync. Returns whether categories
 * (or finish bundle names) actually changed so callers can bump the LWW stamp.
 */
export function normalizePersistedSettings(settings: Settings): {
  settings: Settings
  changed: boolean
} {
  const categoriesBefore = settings.categories ?? []
  const needsCategoryUpgrade = hasAbbreviatedCategories(categoriesBefore)
  const categories = ensurePatchInstallCategory(
    ensureStairRiseCategory(
      upgradeAbbreviatedCategories(categoriesBefore),
      settings.hoursPerStair ?? 0.5,
    ),
  )
  const bundlesBefore = settings.finishSystemBundles ?? []
  const bundles = bundlesBefore.length
    ? upgradeFinishSystemBundleNames(bundlesBefore)
    : bundlesBefore
  const bundlesChanged =
    bundles.length !== bundlesBefore.length ||
    bundles.some((b, i) =>
      b.categoryNames.some(
        (n, j) => n !== bundlesBefore[i]?.categoryNames[j],
      ),
    )
  const categoriesChanged =
    needsCategoryUpgrade ||
    categories.length !== categoriesBefore.length ||
    categories.some((c, i) => {
      const prev = categoriesBefore[i]
      return (
        !prev ||
        c.name !== prev.name ||
        c.defaultHours !== prev.defaultHours ||
        c.hoursPer1000SqFt !== prev.hoursPer1000SqFt ||
        c.autoHours !== prev.autoHours
      )
    })
  if (!categoriesChanged && !bundlesChanged) {
    return { settings, changed: false }
  }
  return {
    settings: {
      ...settings,
      categories,
      finishSystemBundles: bundles,
    },
    changed: true,
  }
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      settings: buildDefaultSettings(),
      settingsUpdatedAt: Date.now(),
      saveSettings: () =>
        set((state) => touchSettings({ ...state.settings })),
      updateSettings: (patch) =>
        set((state) => touchSettings({ ...state.settings, ...patch })),
      updateCompany: (patch) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            company: { ...state.settings.company, ...patch },
          }),
        ),
      addCategory: () =>
        set((state) =>
          touchSettings({
            ...state.settings,
            categories: [
              ...state.settings.categories,
              {
                id: createId('cat'),
                name: 'New category',
                defaultHours: 0,
                hoursPer1000SqFt: 0,
                autoHours: false,
                hoursPerStair: 0,
                autoStairHours: false,
                hourlyRate: null,
                defaultMaterials: 0,
                materialsPerSqFt: 0,
                autoMaterials: true,
                description: '',
              },
            ],
          }),
        ),
      updateCategory: (id, patch) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            categories: state.settings.categories.map((cat) =>
              cat.id === id ? { ...cat, ...patch } : cat,
            ),
          }),
        ),
      removeCategory: (id) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            categories: state.settings.categories.filter((cat) => cat.id !== id),
          }),
        ),
      moveCategory: (id, direction) =>
        set((state) => {
          const categories = [...state.settings.categories]
          const index = categories.findIndex((cat) => cat.id === id)
          const target = index + direction
          if (index === -1 || target < 0 || target >= categories.length) {
            return state
          }
          ;[categories[index], categories[target]] = [
            categories[target],
            categories[index],
          ]
          return touchSettings({ ...state.settings, categories })
        }),
      addMaterialDef: (overrides) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            materialCatalog: [
              ...state.settings.materialCatalog,
              {
                id: createId('mat'),
                name: 'New material',
                category: 'other',
                unit: 'each',
                unitPrice: 0,
                coverageSqFt: 0,
                coats: 1,
                widthIn: 0,
                adhesiveId: '',
                supplier: CATALOG_SUPPLIER,
                autoApply: false,
                favorite: false,
                ...overrides,
              },
            ],
          }),
        ),
      updateMaterialDef: (id, patch) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            materialCatalog: state.settings.materialCatalog.map((m) =>
              m.id === id ? { ...m, ...patch } : m,
            ),
          }),
        ),
      removeMaterialDef: (id) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            materialCatalog: state.settings.materialCatalog.filter(
              (m) => m.id !== id,
            ),
          }),
        ),
      updateJobTypeProfile: (jobType, patch) =>
        set((state) => {
          const profiles = [...(state.settings.jobTypeProfiles ?? [])]
          const index = profiles.findIndex((p) => p.jobType === jobType)
          if (index >= 0) {
            profiles[index] = { ...profiles[index], ...patch }
          } else {
            profiles.push({
              jobType,
              categoryIds: [],
              materialIds: [],
              ...patch,
            })
          }
          return touchSettings({
            ...state.settings,
            jobTypeProfiles: profiles,
          })
        }),
      addBidLine: () =>
        set((state) =>
          touchSettings({
            ...state.settings,
            bidLines: [
              ...state.settings.bidLines,
              {
                id: createId('bltpl'),
                title: 'New bid line',
                description: '',
              },
            ],
          }),
        ),
      updateBidLine: (id, patch) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            bidLines: state.settings.bidLines.map((line) =>
              line.id === id ? { ...line, ...patch } : line,
            ),
          }),
        ),
      removeBidLine: (id) =>
        set((state) =>
          touchSettings({
            ...state.settings,
            bidLines: state.settings.bidLines.filter((line) => line.id !== id),
          }),
        ),
      resetToDefaults: () =>
        set(touchSettings(buildDefaultSettings())),
    }),
    {
      name: 'hw-estimator-settings',
      version: 42,
      migrate: (persisted) => {
        const state = persisted as SettingsState
        if (state?.settings) {
          const defaults = buildDefaultSettings()
          if (state.settingsUpdatedAt == null) {
            state.settingsUpdatedAt = Date.now()
          }
          const abbreviatedBefore = hasAbbreviatedCategories(
            state.settings.categories ?? [],
          )
          const companyBefore = state.settings.company ?? defaults.company
          const companyFilled = {
            ...defaults.company,
            ...Object.fromEntries(
              Object.entries(companyBefore).map(([key, value]) => [
                key,
                typeof value === 'string' && value.trim()
                  ? value.trim()
                  : defaults.company[key as keyof typeof defaults.company],
              ]),
            ),
          } as typeof defaults.company
          const companyChanged = (
            Object.keys(defaults.company) as Array<keyof typeof defaults.company>
          ).some((key) => (companyBefore[key] ?? '').trim() !== companyFilled[key])

          // Seed defaults (LOBA + Pallmann + sanding + Rustic) keyed by id, used
          // to backfill pricing/coverage/unit onto catalog rows the user hasn't
          // priced (still at $0), so newly sourced prices reach saved catalogs.
          const brandedSeedById = new Map(
            [
              ...buildLobaMaterials(),
              ...buildPallmannMaterials(),
              ...buildSandingMaterials(),
              ...buildRusticMaterials(),
            ].map((m) => [m.id, m]),
          )

          // Legacy generic palm-sander / multi-disc paper rows now replaced by
          // Festool 5" disc entries; drop the untouched ($0) originals.
          const legacyPaperIds = new Set(
            [50, 60, 80, 100, 120].flatMap((g) => [
              `mat_shop_multi_disc_paper_${g}_grit`,
              `mat_shop_palm_sander_paper_${g}_grit`,
            ]),
          )

          // Legacy single-width unfinished-lumber rows (default 3.25") now
          // replaced by one row per available width; drop the untouched originals.
          const legacyLumberIds = new Set(
            [
              '#1 Common American Cherry',
              '#1 Common Hickory',
              '#1 Common Red Oak',
              '#1 Common White Oak',
              '#1 Common Yellow Birch',
              '#2 Common American Cherry',
              '#2 Common White Oak',
              '#2 Common Red Oak',
              '#2 Common Yellow Birch',
              'Character / #2 Common Hickory',
              '1st Grade Maple',
              '2nd Grade Maple',
              '3rd Grade Maple',
              'Ash',
              'Select American Cherry',
              'Select Hickory',
              'Select Red Oak',
              'Select White Oak',
              'Select Yellow Birch',
            ].map(
              (n) =>
                `mat_rustic_${`${n} (Unfinished Solid)`
                  .replace(/[^a-z0-9]+/gi, '_')
                  .toLowerCase()}`,
            ),
          )

          // Merge the branded product lines into an existing catalog (add any by
          // id that aren't already present) so saved catalogs pick them up, and
          // backfill price/coverage on branded rows still left at $0.
          const existingCatalog = (
            state.settings.materialCatalog ?? buildDefaultMaterials()
          )
            .filter((m) => {
              if (legacyPaperIds.has(m.id) && (m.unitPrice ?? 0) === 0)
                return false
              // Only drop the old lumber rows the user hasn't re-widthed.
              if (legacyLumberIds.has(m.id) && (m.widthIn ?? 0) === 3.25)
                return false
              return true
            })
            .map((m) => {
            const seed = brandedSeedById.get(m.id)
            const priced =
              seed && (m.unitPrice ?? 0) === 0
                ? {
                    ...m,
                    unitPrice: seed.unitPrice,
                    coverageSqFt: seed.coverageSqFt,
                    coats: seed.coats,
                    unit: seed.unit || m.unit,
                    widthIn: m.widthIn || seed.widthIn,
                  }
                : m
            // Rustic pricing overrides duplicates unconditionally (per request).
            const overridden =
              priced.id in RUSTIC_PRICE_OVERRIDES
                ? { ...priced, unitPrice: RUSTIC_PRICE_OVERRIDES[priced.id] }
                : priced
            // Backfill structured species/grade onto lumber rows saved before
            // the catalog tracked them (matched by id against the seed).
            const withMeta =
              overridden.category === 'lumber'
                ? normalizeLumberMaterial(overridden, seed)
                : overridden
            return {
              ...withMeta,
              // Legacy: Sealer/Stain were miscategorized as finish topcoats.
              category:
                withMeta.id === 'mat_sealer'
                  ? 'sealer'
                  : withMeta.id === 'mat_stain'
                    ? 'stain'
                    : withMeta.category,
              finishKind:
                withMeta.finishKind ??
                inferFinishKind({
                  ...withMeta,
                  category:
                    withMeta.id === 'mat_sealer'
                      ? 'sealer'
                      : withMeta.id === 'mat_stain'
                        ? 'stain'
                        : withMeta.category,
                }),
              supplier: CATALOG_SUPPLIER,
              autoApply: withMeta.autoApply ?? false,
              favorite: withMeta.favorite ?? false,
            }
          })
          const existingIds = new Set(existingCatalog.map((m) => m.id))
          const seededToAdd = [
            ...buildLobaMaterials(),
            ...buildPallmannMaterials(),
            ...buildSandingMaterials(),
            ...buildRusticMaterials(),
            ...buildStairLumberParts(),
          ]
            .filter((m) => !existingIds.has(m.id))
            .map((m) => ({ ...m, supplier: CATALOG_SUPPLIER }))

          const existingCategories =
            state.settings.materialCategories ?? defaults.materialCategories
          const mergedCategories = [
            ...existingCategories,
            ...[...LOBA_CATEGORIES, ...RUSTIC_CATEGORIES].filter(
              (c) => !existingCategories.includes(c),
            ),
          ]

          const existingSuppliers = state.settings.suppliers ?? []
          const mergedSuppliers = [
            ...existingSuppliers,
            ...[
              CATALOG_SUPPLIER,
              LOBA_SUPPLIER,
              PALLMANN_SUPPLIER,
              FESTOOL_SUPPLIER,
              ...RUSTIC_SUPPLIERS,
            ].filter((s) => !existingSuppliers.includes(s)),
          ]

          state.settings = {
            ...state.settings,
            company: companyFilled,
            categories: ensurePatchInstallCategory(
              ensureStairRiseCategory(
                upgradeAbbreviatedCategories(
                  (state.settings.categories ?? defaults.categories).map((c) => ({
                    ...c,
                    // A saved rate of 0 was never chargeable — treat as "use default".
                    hourlyRate: c.hourlyRate || null,
                    materialsPerSqFt: c.materialsPerSqFt ?? 0,
                    autoMaterials: c.autoMaterials ?? true,
                    hoursPer1000SqFt: c.hoursPer1000SqFt ?? 0,
                    autoHours: c.autoHours ?? false,
                    hoursPerStair: c.hoursPerStair ?? 0,
                    autoStairHours: c.autoStairHours ?? false,
                    description: c.description ?? '',
                  })),
                ),
                state.settings.hoursPerStair ?? defaults.hoursPerStair,
              ),
            ),
            hoursPer100SqFt:
              state.settings.hoursPer100SqFt ??
              (() => {
                const legacy = (state.settings as unknown as { hoursPerSqFt?: number })
                  .hoursPerSqFt
                return legacy != null ? legacy * 100 : defaults.hoursPer100SqFt
              })(),
            hoursPerStair: state.settings.hoursPerStair ?? defaults.hoursPerStair,
            hoursPerLanding:
              state.settings.hoursPerLanding ?? defaults.hoursPerLanding,
            hoursPerWeave: state.settings.hoursPerWeave ?? defaults.hoursPerWeave,
            ...(() => {
              const rawJobTypes = state.settings.jobTypes ?? defaults.jobTypes
              const categories = ensurePatchInstallCategory(
                ensureStairRiseCategory(
                  upgradeAbbreviatedCategories(
                    state.settings.categories ?? defaults.categories,
                  ),
                  state.settings.hoursPerStair ?? defaults.hoursPerStair,
                ),
              )
              const catalog =
                state.settings.materialCatalog ?? defaults.materialCatalog
              const existing = state.settings.jobTypeProfiles
              const synced = existing?.length
                ? syncJobTypeProfiles(rawJobTypes, existing)
                : buildDefaultJobTypeProfiles(rawJobTypes, categories, catalog)
              const withStairs = ensureStairsJobType(
                rawJobTypes,
                synced,
                categories,
                catalog,
              )
              return {
                jobTypes: withStairs.jobTypes,
                // Profiles are user-owned: do not force-add categories/materials
                // the user did not select on the profile.
                jobTypeProfiles: withStairs.jobTypeProfiles,
              }
            })(),
            suppliers: mergedSuppliers,
            materialCategories: mergedCategories,
            materialCatalog: [...existingCatalog, ...seededToAdd],
            finishSystemBundles:
              state.settings.finishSystemBundles?.length
                ? upgradeFinishSystemBundleNames(
                    state.settings.finishSystemBundles,
                  )
                : buildDefaultFinishSystemBundles(),
            wasteFactor: state.settings.wasteFactor ?? defaults.wasteFactor,
            adhesiveWidthThresholdIn:
              state.settings.adhesiveWidthThresholdIn ??
              defaults.adhesiveWidthThresholdIn,
            bidLines: (() => {
              const lines = normalizeBidLineTemplates(
                state.settings.bidLines ?? defaults.bidLines,
                defaults.bidLines,
              )
              const ids = new Set(lines.map((l) => l.id))
              const missing = defaults.bidLines.filter((l) => !ids.has(l.id))
              return missing.length ? [...lines, ...missing] : lines
            })(),
            bidTerms: (() => {
              const current = state.settings.bidTerms ?? ''
              const legacyDefault =
                'This estimate is valid for 30 days. Prices are subject to change based on ' +
                'unforeseen subfloor conditions discovered during the job. A 50% deposit is ' +
                'required to schedule work, with the balance due upon completion.'
              if (!current.trim() || current.trim() === legacyDefault) {
                return defaults.bidTerms
              }
              return current
            })(),
            acceptanceDefaults: normalizeAcceptanceDefaults(
              state.settings.acceptanceDefaults,
            ),
          }
          // Shop label / company backfill must beat cloud LWW or the next sync reverts it.
          if (abbreviatedBefore || companyChanged) {
            state.settingsUpdatedAt = Date.now()
          }
        }
        return state
      },
      onRehydrateStorage: () => (state) => {
        if (!state?.settings) return
        const normalized = normalizePersistedSettings(state.settings)
        if (!normalized.changed) return
        queueMicrotask(() => {
          useSettingsStore.setState({
            settings: normalized.settings,
            settingsUpdatedAt: Date.now(),
          })
        })
      },
    },
  ),
)
