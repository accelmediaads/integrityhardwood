import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useUiStore } from '../store/useUiStore'
import { CustomerForm } from '../features/customer/CustomerForm'
import { BidDetailsSection } from '../features/bid/BidDetailsSection'
import { AreasSection } from '../features/areas/AreasSection'
import { MaterialsSection } from '../features/materials/MaterialsSection'
import { FloorOptionsSection } from '../features/materials/FloorOptionsSection'
import { JobFilesSection } from '../features/job/JobFilesSection'
import { ExtendedFollowUpSection } from '../features/followup/ExtendedFollowUpSection'
import { FutureNotesSection } from '../features/followup/FutureNotesSection'
import { WorksheetGrid } from '../features/worksheet/WorksheetGrid'
import { JobAspectsSection } from '../features/worksheet/JobAspectsSection'
import { TotalsSidebar } from '../features/worksheet/TotalsSidebar'
import { Button } from '../ui/Button'
import { useAuthStore } from '../store/useAuthStore'
import { lumberDisplayLabel } from '../services/lumber'
import {
  createArea,
  createBlankLineItem,
  createPatchArea,
  materialLinesForDef,
  resetLineItemHoursToDefaults,
  syncWorksheetAutoFields,
} from '../services/estimateFactory'
import {
  effectiveJobTypesOnEstimate,
  ensureMaterialsForJobTypes,
  ensureWorksheetForJobTypes,
  estimateAspectsNeedSync,
  lineItemFromCategory,
  lineItemsFromProfile,
  materialsNeedAreaJobTypeSync,
  resolveJobTypeSeeding,
  syncEstimateAspects,
} from '../services/jobTypeProfile'

/** Bump when profile→aspect tagging rules change so open jobs re-sync once. */
export const JOB_TYPE_ASPECT_SYNC_REV = 2
import { syncPatchInstallLines } from '../services/patchInstall'
import {
  patchLumberNeedsSync,
  resolveJobFlooringMaterialId,
  syncPatchLumberMaterials,
  syncPatchLumberSelections,
} from '../services/patchLumber'
import {
  computeTotals,
  deriveAreaRatesFromWorksheet,
  totalStairRises,
} from '../services/calc'
import { syncStairMaterials, stairMaterialsNeedSync } from '../services/stairMaterials'
import {
  jobTypeBidLinesNeedSync,
  syncJobTypeBidLines,
} from '../services/bidLines'
import { isFlooringLumber } from '../services/lumber'
import { acceptFloorOption, canMarkBidAccepted } from '../services/floorOptions'
import { acceptFinish, unacceptFinish } from '../services/finishOptions'
import { isEstimateLocked } from '../services/estimateLock'
import type { EstimateStatus, JobInfo } from '../types/estimate'
import { downloadJobIcs } from '../services/ics'
import { normalizeExtendedFollowUp } from '../services/followUp'
import {
  updateEstimatePricing,
  type PricingUpdateResult,
} from '../services/updatePricing'

const STATUSES: EstimateStatus[] = [
  'draft',
  'sent',
  'deferred',
  'accepted',
  'done',
  'declined',
]

export function EstimateEditor() {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const estimate = useEstimatesStore((s) => s.estimates.find((e) => e.id === id))
  const updateEstimate = useEstimatesStore((s) => s.updateEstimate)
  const updateLineItem = useEstimatesStore((s) => s.updateLineItem)
  const setLineItems = useEstimatesStore((s) => s.setLineItems)
  const removeLineItem = useEstimatesStore((s) => s.removeLineItem)
  const addArea = useEstimatesStore((s) => s.addArea)
  const updateArea = useEstimatesStore((s) => s.updateArea)
  const removeArea = useEstimatesStore((s) => s.removeArea)
  const addMaterials = useEstimatesStore((s) => s.addMaterials)
  const updateMaterial = useEstimatesStore((s) => s.updateMaterial)
  const removeMaterial = useEstimatesStore((s) => s.removeMaterial)
  const addFile = useEstimatesStore((s) => s.addFile)
  const updateFile = useEstimatesStore((s) => s.updateFile)
  const removeFile = useEstimatesStore((s) => s.removeFile)
  const settings = useSettingsStore((s) => s.settings)
  const setCardCollapsed = useUiStore((s) => s.setCardCollapsed)
  const canOpenEstimate = useAuthStore((s) => s.canOpenEstimate)
  const canChangeStatus = useAuthStore((s) =>
    s.hasPermission('changeJobStatus'),
  )
  const jobTypes = settings.jobTypes

  useEffect(() => {
    if (estimate && !canOpenEstimate(estimate)) {
      navigate('/', { replace: true })
    }
  }, [estimate, canOpenEstimate, navigate])

  useEffect(() => {
    if (!estimate) return
    const hash = window.location.hash.replace(/^#/, '')
    if (!hash) return
    if (hash === 'job-files') setCardCollapsed('job-files', false)
    const t = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 80)
    return () => window.clearTimeout(t)
  }, [estimate?.id, estimate?.files?.length, setCardCollapsed])

  // Floor type is derived from lumber on the estimate (species, grade, width).
  const derivedFloorType = estimate
    ? Array.from(
        new Set(
          estimate.materials
            .filter((m) => m.category === 'lumber' && !m.stairAuto)
            .map((m) => {
              const def = settings.materialCatalog.find(
                (d) => d.id === m.materialId,
              )
              if (def && !isFlooringLumber(def)) return ''
              return lumberDisplayLabel(
                def?.species ?? m.name,
                def?.grade ?? '',
                m.widthIn,
              )
            })
            .filter(Boolean),
        ),
      ).join(' + ')
    : ''

  useEffect(() => {
    if (!estimate) return
    if (derivedFloorType && derivedFloorType !== estimate.job.floorType) {
      updateEstimate(estimate.id, {
        job: { ...estimate.job, floorType: derivedFloorType },
      })
    }
  }, [estimate, derivedFloorType, updateEstimate])

  const jobSquareFeet = useMemo(() => {
    if (!estimate) return 0
    return computeTotals(estimate, settings).jobSquareFeet
  }, [estimate, settings])

  useEffect(() => {
    if (!estimate) return

    // Seed only brand-new / migrated blanks — not worksheets the user cleared.
    if (
      estimate.lineItems.length === 0 &&
      settings.categories.length > 0 &&
      !(estimate.omittedCategoryKeys?.length)
    ) {
      const seeded = lineItemsFromProfile(settings, estimate.job.jobType)
      if (seeded.length > 0) {
        setLineItems(estimate.id, seeded)
        return
      }
    }

    const stairRises = totalStairRises(estimate.areas)
    const areaJobTypes = effectiveJobTypesOnEstimate(
      estimate.areas,
      estimate.job.jobType,
    )
    const withAreaLines = ensureWorksheetForJobTypes(
      estimate.lineItems,
      settings,
      areaJobTypes,
      estimate.omittedCategoryKeys,
    )
    const withPatchLines = syncPatchInstallLines(
      withAreaLines,
      estimate.areas,
      settings,
      estimate.job.jobType,
      estimate.omittedCategoryKeys,
    )
    const synced = syncWorksheetAutoFields(
      withPatchLines,
      jobSquareFeet,
      stairRises,
      estimate.areas,
      estimate.job.jobType,
      settings.hoursPerStair,
      settings,
    )
    let lineItemsChanged =
      synced.length !== estimate.lineItems.length ||
      synced.some(
        (item, index) =>
          item.id !== estimate.lineItems[index]?.id ||
          item.category !== estimate.lineItems[index]?.category ||
          item.hours !== estimate.lineItems[index]?.hours ||
          item.materials !== estimate.lineItems[index]?.materials ||
          item.autoStairHours !== estimate.lineItems[index]?.autoStairHours ||
          item.autoHours !== estimate.lineItems[index]?.autoHours ||
          item.hoursPerStair !== estimate.lineItems[index]?.hoursPerStair ||
          item.hoursPer1000SqFt !== estimate.lineItems[index]?.hoursPer1000SqFt,
      )
    // Derived recalculation must not bump the sync clock — otherwise opening
    // a stale job can overwrite a newer copy from another device.

    const derivedAreaRates = deriveAreaRatesFromWorksheet(
      synced,
      estimate.areaRates,
    )
    if (
      derivedAreaRates.hoursPer100SqFt !== estimate.areaRates.hoursPer100SqFt
    ) {
      updateEstimate(
        estimate.id,
        { areaRates: derivedAreaRates },
        { touch: false },
      )
    }

    let nextMaterials = estimate.materials
    let materialsChanged = false

    if (
      stairMaterialsNeedSync(
        { ...estimate, materials: nextMaterials },
        settings.materialCatalog,
      )
    ) {
      nextMaterials = syncStairMaterials(
        { ...estimate, materials: nextMaterials },
        settings.materialCatalog,
      )
      materialsChanged = true
    }

    if (
      materialsNeedAreaJobTypeSync(
        nextMaterials,
        settings,
        areaJobTypes,
        estimate.omittedMaterialIds,
      )
    ) {
      nextMaterials = ensureMaterialsForJobTypes(
        nextMaterials,
        settings,
        areaJobTypes,
        estimate.omittedMaterialIds,
      )
      materialsChanged = true
    }

    let nextAreas = estimate.areas
    let areasChanged = false
    const jobFlooringMaterialId = resolveJobFlooringMaterialId(
      { ...estimate, materials: nextMaterials },
      settings.materialCatalog,
    )
    const withPatchLumber = syncPatchLumberSelections(
      nextAreas,
      jobFlooringMaterialId,
      estimate.job.jobType,
    )
    if (withPatchLumber !== nextAreas) {
      nextAreas = withPatchLumber
      areasChanged = true
    }
    if (
      patchLumberNeedsSync(
        { ...estimate, areas: nextAreas, materials: nextMaterials },
        settings,
      )
    ) {
      nextMaterials = syncPatchLumberMaterials(
        nextMaterials,
        nextAreas,
        settings,
        estimate.job.jobType,
        jobFlooringMaterialId,
      )
      materialsChanged = true
    }

    let nextLineItems = synced
    let nextAspects = estimate.jobAspects
    let nextOmittedAspectIds = estimate.omittedAspectIds ?? []
    let aspectsChanged = false
    let omittedAspectsChanged = false
    let nextBidLines = estimate.bid.lines ?? []
    let bidLinesChanged = false
    let syncRevChanged = false
    const working = {
      ...estimate,
      areas: nextAreas,
      lineItems: nextLineItems,
      materials: nextMaterials,
    }
    const needsAspectRev =
      (estimate.jobTypeAspectSyncRev ?? 0) < JOB_TYPE_ASPECT_SYNC_REV
    if (needsAspectRev || estimateAspectsNeedSync(working, settings)) {
      const aspectSync = syncEstimateAspects(working, settings)
      // Keep user-edited presentation fields; sync only owns membership/tagging.
      nextAspects = aspectSync.jobAspects.map((a) => {
        const prev = (estimate.jobAspects ?? []).find((p) => p.id === a.id)
        if (!prev) return a
        return {
          ...a,
          label: prev.label,
          description: prev.description,
          includes: prev.includes,
          optional: prev.optional,
          included: prev.included,
          groupId: prev.groupId,
          sortOrder: prev.sortOrder,
        }
      })
      nextLineItems = aspectSync.lineItems
      nextMaterials = aspectSync.materials
      nextOmittedAspectIds = aspectSync.omittedAspectIds
      aspectsChanged =
        nextAspects.length !== (estimate.jobAspects ?? []).length ||
        nextAspects.some((a) => {
          const prev = (estimate.jobAspects ?? []).find((p) => p.id === a.id)
          return (
            prev == null ||
            prev.label !== a.label ||
            prev.description !== a.description ||
            prev.optional !== a.optional
          )
        }) ||
        (estimate.jobAspects ?? []).some(
          (p) => !nextAspects.some((a) => a.id === p.id),
        )
      omittedAspectsChanged =
        [...nextOmittedAspectIds].sort().join('|') !==
        [...(estimate.omittedAspectIds ?? [])].sort().join('|')
      materialsChanged =
        materialsChanged ||
        nextMaterials.length !== estimate.materials.length ||
        nextMaterials.some(
          (line, i) =>
            line.id !== estimate.materials[i]?.id ||
            line.aspectId !== estimate.materials[i]?.aspectId,
        )
      lineItemsChanged =
        lineItemsChanged ||
        nextLineItems.some(
          (item, i) =>
            item.id !== estimate.lineItems[i]?.id ||
            item.aspectId !== estimate.lineItems[i]?.aspectId,
        )
      if (needsAspectRev) syncRevChanged = true
    }

    const bidWorking = {
      ...working,
      lineItems: nextLineItems,
      materials: nextMaterials,
      jobAspects: nextAspects,
    }
    if (jobTypeBidLinesNeedSync(bidWorking)) {
      nextBidLines = syncJobTypeBidLines(bidWorking)
      bidLinesChanged = true
    }

    if (lineItemsChanged) {
      setLineItems(estimate.id, nextLineItems, { touch: false })
    }

    if (
      materialsChanged ||
      areasChanged ||
      aspectsChanged ||
      omittedAspectsChanged ||
      bidLinesChanged ||
      syncRevChanged
    ) {
      updateEstimate(
        estimate.id,
        {
          ...(materialsChanged ? { materials: nextMaterials } : {}),
          ...(areasChanged ? { areas: nextAreas } : {}),
          ...(aspectsChanged ? { jobAspects: nextAspects } : {}),
          ...(omittedAspectsChanged
            ? { omittedAspectIds: nextOmittedAspectIds }
            : {}),
          ...(bidLinesChanged
            ? { bid: { ...estimate.bid, lines: nextBidLines } }
            : {}),
          ...(syncRevChanged
            ? { jobTypeAspectSyncRev: JOB_TYPE_ASPECT_SYNC_REV }
            : {}),
        },
        { touch: false },
      )
    }
  }, [
    estimate?.id,
    estimate?.lineItems,
    estimate?.areas,
    estimate?.materials,
    estimate?.jobAspects,
    estimate?.bid,
    estimate?.omittedMaterialIds,
    estimate?.omittedCategoryKeys,
    estimate?.omittedAspectIds,
    estimate?.jobTypeAspectSyncRev,
    estimate?.areaRates,
    estimate?.job.squareFeet,
    estimate?.job.jobType,
    jobSquareFeet,
    settings.categories,
    settings.materialCatalog,
    settings.jobTypeProfiles,
    setLineItems,
    updateEstimate,
  ])

  const [pricingStatus, setPricingStatus] = useState('')

  const handleUpdatePricing = () => {
    if (!estimate) return
    const result: PricingUpdateResult = updateEstimatePricing(
      estimate,
      settings,
    )
    updateEstimate(estimate.id, result.patch)
    const parts = [
      result.materialsUpdated > 0
        ? `${result.materialsUpdated} material${result.materialsUpdated === 1 ? '' : 's'}`
        : null,
      result.laborUpdated > 0
        ? `${result.laborUpdated} labor line${result.laborUpdated === 1 ? '' : 's'}`
        : null,
    ].filter(Boolean)
    const summary =
      parts.length > 0
        ? `Updated ${parts.join(' and ')}.`
        : 'Prices already matched current settings.'
    const orphan =
      result.orphanMaterials > 0
        ? ` ${result.orphanMaterials} material${result.orphanMaterials === 1 ? '' : 's'} had no catalog match.`
        : ''
    setPricingStatus(`${summary}${orphan} Estimate date set to today.`)
  }

  if (!estimate) {
    return (
      <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep p-12 text-center">
        <p className="font-display text-lg font-semibold text-cream">
          Estimate not found
        </p>
        <div className="mt-4 flex justify-center">
          <Button onClick={() => navigate('/')}>Back to estimates</Button>
        </div>
      </div>
    )
  }

  const handleJobChange = (patch: Partial<JobInfo>) => {
    const nextJob = { ...estimate.job, ...patch }
    if (
      patch.jobType !== undefined &&
      patch.jobType &&
      patch.jobType !== estimate.job.jobType
    ) {
      const { lineItems, materials } = resolveJobTypeSeeding(
        settings,
        patch.jobType,
        estimate.materials,
      )
      updateEstimate(estimate.id, {
        job: nextJob,
        lineItems,
        materials,
        omittedMaterialIds: [],
        omittedCategoryKeys: [],
      })
      return
    }
    updateEstimate(estimate.id, { job: nextJob })
  }

  const removeLine = (lineId: string) => {
    removeLineItem(estimate.id, lineId)
  }

  const addLine = (categoryId?: string) => {
    let next = createBlankLineItem(estimate.areaHourlyRate)
    if (categoryId) {
      const cat = settings.categories.find((c) => c.id === categoryId)
      if (cat) next = lineItemFromCategory(cat, settings)
    }
    const key = next.category.trim().toLowerCase()
    const omittedCategoryKeys = (estimate.omittedCategoryKeys ?? []).filter(
      (k) => k !== key,
    )
    updateEstimate(estimate.id, {
      lineItems: [...estimate.lineItems, next],
      omittedCategoryKeys,
    })
  }

  const resetHours = () => {
    setLineItems(
      estimate.id,
      resetLineItemHoursToDefaults(estimate.lineItems, settings),
    )
  }

  const totals = computeTotals(estimate, settings)
  const hasAreas = estimate.areas.length > 0
  const locked = isEstimateLocked(estimate)

  const followUpAndNotes = (
    <>
      <ExtendedFollowUpSection
        value={estimate.extendedFollowUp}
        onChange={(next) => {
          setPricingStatus('')
          updateEstimate(estimate.id, {
            extendedFollowUp: normalizeExtendedFollowUp(next),
          })
        }}
        onUpdatePricing={locked ? undefined : handleUpdatePricing}
        pricingStatus={pricingStatus}
        context={locked ? 'completed-job' : 'default'}
      />
      <FutureNotesSection
        value={estimate.futureNotes ?? ''}
        onChange={(next) =>
          updateEstimate(estimate.id, { futureNotes: next })
        }
      />
    </>
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => navigate('/')}>
            ← Estimates
          </Button>
          <h1 className="font-display text-2xl font-bold text-cream">
            {estimate.customer.name || 'Untitled estimate'}
          </h1>
          {locked ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-emerald-300">
              Locked
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Status
          </label>
          {canChangeStatus ? (
            <select
              value={estimate.status}
              onChange={(e) => {
                const next = e.target.value as EstimateStatus
                if (next === 'accepted' && !canMarkBidAccepted(estimate)) {
                  window.alert(
                    'Choose the lumber type under Floor options (Accept lumber) before marking this bid accepted.',
                  )
                  return
                }
                updateEstimate(estimate.id, { status: next })
              }}
              className="rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm capitalize text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
            >
              {STATUSES.map((status) => (
                <option key={status} value={status} className="capitalize">
                  {status}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm capitalize text-cream/80">
              {estimate.status}
            </span>
          )}
          <Button
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimate.id}/materials`)}
          >
            Pull sheet
          </Button>
          <Button
            variant="secondary"
            disabled={!estimate.dates.startDate}
            title={
              estimate.dates.startDate
                ? 'Add job to calendar'
                : 'Set a start date first'
            }
            onClick={() => downloadJobIcs(estimate)}
          >
            Add to calendar
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              navigate(`/estimate/${estimate.id}/acceptance/preview`)
            }
          >
            View Acceptance
          </Button>
          <Button onClick={() => navigate(`/estimate/${estimate.id}/bid`)}>
            View Bid / PDF
          </Button>
        </div>
      </div>

      <div className="space-y-5">
        {locked ? (
          <div className="rounded-[4px] border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-cream/80">
            <p className="font-medium text-emerald-200">Job locked</p>
            <p className="mt-1 text-cream/60">
              Pricing and scope are frozen. Schedule a follow-up, add future
              notes, or attach files below. Change status to unlock editing.
            </p>
          </div>
        ) : null}

        {locked ? followUpAndNotes : null}

        <fieldset
          disabled={locked}
          className={`min-w-0 space-y-5 border-0 p-0 ${
            locked ? 'opacity-60' : ''
          }`}
        >
          <CustomerForm
            customer={estimate.customer}
            dates={estimate.dates}
            job={estimate.job}
            jobTypes={jobTypes}
            sqFtLocked={hasAreas}
            computedSqFt={totals.areaSquareFeet}
            floorTypeLocked={!!derivedFloorType}
            onCustomerChange={(patch) =>
              updateEstimate(estimate.id, {
                customer: { ...estimate.customer, ...patch },
              })
            }
            onDatesChange={(patch) =>
              updateEstimate(estimate.id, {
                dates: { ...estimate.dates, ...patch },
              })
            }
            onJobChange={handleJobChange}
          />

          <AreasSection
            areas={estimate.areas}
            areaHourlyRate={estimate.areaHourlyRate}
            lineItems={estimate.lineItems}
            jobSquareFeet={totals.jobSquareFeet}
            jobTypes={jobTypes}
            defaultJobType={estimate.job.jobType}
            materialCatalog={settings.materialCatalog}
            onAdd={(type) => addArea(estimate.id, createArea(type))}
            jobFlooringMaterialId={resolveJobFlooringMaterialId(
              estimate,
              settings.materialCatalog,
            )}
            onAddPatch={(parentId) => {
              const parent = estimate.areas.find((a) => a.id === parentId)
              if (!parent) return
              addArea(
                estimate.id,
                createPatchArea(parent, {
                  lumberMaterialId: resolveJobFlooringMaterialId(
                    estimate,
                    settings.materialCatalog,
                  ),
                }),
              )
            }}
            onChange={(areaId, patch) => updateArea(estimate.id, areaId, patch)}
            onRemove={(areaId) => removeArea(estimate.id, areaId)}
          />

          <FloorOptionsSection
            estimate={estimate}
            settings={settings}
            onChange={(floorOptions) =>
              updateEstimate(estimate.id, { floorOptions })
            }
            onAcceptOption={(optionId) => {
              const current = useEstimatesStore
                .getState()
                .estimates.find((e) => e.id === estimate.id)
              if (!current) return
              const result = acceptFloorOption(current, optionId, settings)
              if (!result) return
              const kept = new Set(result.materials.map((m) => m.materialId))
              updateEstimate(estimate.id, {
                ...result,
                omittedMaterialIds: (current.omittedMaterialIds ?? []).filter(
                  (id) => !kept.has(id),
                ),
              })
            }}
            onAcceptFinish={(materialId) => {
              const current = useEstimatesStore
                .getState()
                .estimates.find((e) => e.id === estimate.id)
              if (!current) return
              const result = acceptFinish(current, materialId, settings)
              if (!result) return
              updateEstimate(estimate.id, {
                materials: result.materials,
                lineItems: result.lineItems,
                acceptedFinishMaterialId: result.acceptedFinishMaterialId,
                omittedMaterialIds: result.omittedMaterialIds,
                omittedCategoryKeys: result.omittedCategoryKeys,
              })
            }}
            onUnacceptFinish={() => {
              const current = useEstimatesStore
                .getState()
                .estimates.find((e) => e.id === estimate.id)
              if (!current) return
              updateEstimate(estimate.id, unacceptFinish(current, settings))
            }}
            onBidFinishChange={(bidFinishMaterialIds) =>
              updateEstimate(estimate.id, { bidFinishMaterialIds })
            }
          />

          <MaterialsSection
            materials={estimate.materials}
            catalog={settings.materialCatalog}
            areas={estimate.areas}
            squareFeet={totals.jobSquareFeet}
            installSquareFeet={totals.installSquareFeet}
            patchSquareFeet={totals.patchSquareFeet}
            wasteFactor={estimate.wasteFactor}
            defaultJobType={estimate.job.jobType}
            settings={settings}
            onAdd={(def) =>
              addMaterials(estimate.id, materialLinesForDef(def, settings))
            }
            onUpdate={(materialId, patch) =>
              updateMaterial(estimate.id, materialId, patch)
            }
            onRemove={(materialId) => removeMaterial(estimate.id, materialId)}
            onReorder={(materials) => updateEstimate(estimate.id, { materials })}
          />

          <JobAspectsSection
            estimate={estimate}
            onChange={(patch) => updateEstimate(estimate.id, patch)}
          />

          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <WorksheetGrid
              lineItems={estimate.lineItems}
              categories={settings.categories}
              settings={settings}
              jobSquareFeet={totals.jobSquareFeet}
              stairRises={totalStairRises(estimate.areas)}
              areas={estimate.areas}
              defaultJobType={estimate.job.jobType}
              onChange={(lineId, patch) =>
                updateLineItem(estimate.id, lineId, patch)
              }
              onRemove={removeLine}
              onReorder={(lineItems) => setLineItems(estimate.id, lineItems)}
              onAdd={addLine}
              onResetHours={resetHours}
            />
            <TotalsSidebar
              estimate={estimate}
              settings={settings}
              onChange={(patch) => updateEstimate(estimate.id, patch)}
            />
          </div>

          <BidDetailsSection
            job={estimate.job}
            bid={estimate.bid}
            bidLineTemplates={settings.bidLines}
            defaultTerms={settings.bidTerms}
            onJobChange={handleJobChange}
            onBidChange={(patch) => {
              const current = useEstimatesStore
                .getState()
                .estimates.find((e) => e.id === estimate.id)
              if (!current) return
              updateEstimate(estimate.id, {
                bid: { ...current.bid, ...patch },
              })
            }}
          />
        </fieldset>

        {!locked ? followUpAndNotes : null}

        <JobFilesSection
          estimateId={estimate.id}
          files={estimate.files ?? []}
          onAdd={(file) => addFile(estimate.id, file)}
          onUpdate={(fileId, patch) => updateFile(estimate.id, fileId, patch)}
          onRemove={(fileId) => removeFile(estimate.id, fileId)}
        />
      </div>
    </div>
  )
}
