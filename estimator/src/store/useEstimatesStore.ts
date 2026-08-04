import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  Area,
  AreaRates,
  BidCustomization,
  Estimate,
  JobFile,
  JobPhoto,
  LineItem,
  MaterialLine,
} from '../types/estimate'
import { duplicateEstimate } from '../services/estimateFactory'
import {
  isEstimateLocked,
  isLockedEditAllowed,
} from '../services/estimateLock'
import { buildDefaultSettings } from '../data/defaultSettings'
import { bidLinesFromSettings, normalizeBidLines } from '../services/bidLines'
import { EMPTY_STAIR_PARTS } from '../services/stairMaterials'
import {
  defaultAspectIdForCategory,
  defaultAspectIdForMaterial,
  ensureJobAspects,
} from '../services/jobAspects'

function migrateBid(bid: BidCustomization | undefined): BidCustomization {
  if (bid?.lines?.length) {
    return { terms: bid.terms ?? '', lines: normalizeBidLines(bid.lines) }
  }
  return {
    terms: bid?.terms ?? '',
    lines: bidLinesFromSettings(buildDefaultSettings().bidLines),
  }
}

interface EstimatesState {
  estimates: Estimate[]
  /**
   * Tombstones for deleted estimates (id → deleted-at ms). Synced to the
   * cloud so a delete on one device isn't resurrected by another's copy.
   */
  deletedEstimates: Record<string, number>
  addEstimate: (estimate: Estimate) => void
  getEstimate: (id: string) => Estimate | undefined
  updateEstimate: (
    id: string,
    patch: Partial<Estimate>,
    options?: { touch?: boolean },
  ) => void
  updateLineItem: (
    estimateId: string,
    lineItemId: string,
    patch: Partial<LineItem>,
  ) => void
  setLineItems: (
    estimateId: string,
    lineItems: LineItem[],
    options?: { touch?: boolean },
  ) => void
  removeLineItem: (estimateId: string, lineItemId: string) => void
  addArea: (estimateId: string, area: Area) => void
  updateArea: (estimateId: string, areaId: string, patch: Partial<Area>) => void
  removeArea: (estimateId: string, areaId: string) => void
  addMaterials: (estimateId: string, lines: MaterialLine[]) => void
  updateMaterial: (
    estimateId: string,
    materialId: string,
    patch: Partial<MaterialLine>,
  ) => void
  removeMaterial: (estimateId: string, materialId: string) => void
  addPhoto: (estimateId: string, photo: JobPhoto) => void
  removePhoto: (estimateId: string, photoId: string) => void
  addFile: (estimateId: string, file: JobFile) => void
  updateFile: (
    estimateId: string,
    fileId: string,
    patch: Partial<JobFile>,
  ) => void
  removeFile: (estimateId: string, fileId: string) => void
  duplicate: (id: string) => Estimate | undefined
  removeEstimate: (id: string) => void
}

/** Bumps the sync clock so cloud merge always prefers this edit. */
function touch(estimate: Estimate): Estimate {
  const now = Date.now()
  return {
    ...estimate,
    // Stay strictly newer even when several edits land in the same ms.
    updatedAt: Math.max(now, (estimate.updatedAt ?? 0) + 1),
    syncVersion: (estimate.syncVersion ?? 0) + 1,
  }
}

export const useEstimatesStore = create<EstimatesState>()(
  persist(
    (set, get) => ({
      estimates: [],
      deletedEstimates: {},
      addEstimate: (estimate) =>
        set((state) => ({ estimates: [estimate, ...state.estimates] })),
      getEstimate: (id) => get().estimates.find((e) => e.id === id),
      updateEstimate: (id, patch, options) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== id) return e
            if (!isLockedEditAllowed(e, patch)) return e
            const next = { ...e, ...patch }
            return options?.touch === false ? next : touch(next)
          }),
        })),
      updateLineItem: (estimateId, lineItemId, patch) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            return touch({
              ...e,
              lineItems: e.lineItems.map((item) =>
                item.id === lineItemId ? { ...item, ...patch } : item,
              ),
            })
          }),
        })),
      setLineItems: (estimateId, lineItems, options) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            const next = { ...e, lineItems }
            return options?.touch === false ? next : touch(next)
          }),
        })),
      removeLineItem: (estimateId, lineItemId) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            const removing = e.lineItems.find((item) => item.id === lineItemId)
            if (!removing) return e
            const key = removing.category.trim().toLowerCase()
            const omitted = new Set(e.omittedCategoryKeys ?? [])
            if (key) omitted.add(key)
            return touch({
              ...e,
              lineItems: e.lineItems.filter((item) => item.id !== lineItemId),
              omittedCategoryKeys: [...omitted],
            })
          }),
        })),
      addArea: (estimateId, area) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            return touch({ ...e, areas: [...e.areas, area] })
          }),
        })),
      updateArea: (estimateId, areaId, patch) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            return touch({
              ...e,
              areas: e.areas.map((area) =>
                area.id === areaId ? { ...area, ...patch } : area,
              ),
            })
          }),
        })),
      removeArea: (estimateId, areaId) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            return touch({
              ...e,
              // Drop the area and any nested patches under it.
              areas: e.areas.filter(
                (a) => a.id !== areaId && a.parentId !== areaId,
              ),
            })
          }),
        })),
      addMaterials: (estimateId, lines) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            const addedIds = new Set(lines.map((l) => l.materialId))
            const omittedMaterialIds = (e.omittedMaterialIds ?? []).filter(
              (id) => !addedIds.has(id),
            )
            return touch({
              ...e,
              materials: [...e.materials, ...lines],
              omittedMaterialIds,
            })
          }),
        })),
      updateMaterial: (estimateId, materialId, patch) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            return touch({
              ...e,
              materials: e.materials.map((line) =>
                line.id === materialId ? { ...line, ...patch } : line,
              ),
            })
          }),
        })),
      removeMaterial: (estimateId, materialId) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId || isEstimateLocked(e)) return e
            const removing = e.materials.filter(
              (line) =>
                line.id === materialId || line.sourceLineId === materialId,
            )
            if (removing.length === 0) return e
            const omitted = new Set(e.omittedMaterialIds ?? [])
            for (const line of removing) {
              if (line.materialId) omitted.add(line.materialId)
            }
            // Clearing the patch picker stops patch-lumber sync from re-adding.
            const clearedAreaIds = new Set(
              removing
                .filter(
                  (l) =>
                    l.patchAuto &&
                    !l.autoAdded &&
                    l.category === 'lumber' &&
                    l.areaId,
                )
                .map((l) => l.areaId!),
            )
            const areas =
              clearedAreaIds.size === 0
                ? e.areas
                : e.areas.map((area) =>
                    clearedAreaIds.has(area.id)
                      ? { ...area, lumberMaterialId: '' }
                      : area,
                  )
            return touch({
              ...e,
              areas,
              materials: e.materials.filter(
                (line) =>
                  line.id !== materialId && line.sourceLineId !== materialId,
              ),
              omittedMaterialIds: [...omitted],
            })
          }),
        })),
      removePhoto: (estimateId, photoId) =>
        set((state) => ({
          estimates: state.estimates.map((e) =>
            e.id === estimateId
              ? touch({
                  ...e,
                  photos: e.photos.filter((photo) => photo.id !== photoId),
                  files: (e.files ?? []).filter(
                    (f) => f.id !== photoId && !(f.kind === 'photo' && f.id === photoId),
                  ),
                })
              : e,
          ),
        })),
      addPhoto: (estimateId, photo) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId) return e
            const asFile: JobFile = {
              id: photo.id,
              name: photo.name,
              mimeType: 'image/jpeg',
              dataUrl: photo.dataUrl,
              kind: 'photo',
              addedAt: photo.addedAt,
              note: '',
            }
            return touch({
              ...e,
              photos: [...e.photos, photo],
              files: [...(e.files ?? []), asFile],
            })
          }),
        })),
      addFile: (estimateId, file) =>
        set((state) => ({
          estimates: state.estimates.map((e) => {
            if (e.id !== estimateId) return e
            const nextFiles = [...(e.files ?? []), file]
            const photos =
              file.kind === 'photo'
                ? [
                    ...e.photos,
                    {
                      id: file.id,
                      name: file.name,
                      dataUrl: file.dataUrl,
                      addedAt: file.addedAt,
                    } satisfies JobPhoto,
                  ]
                : e.photos
            return touch({ ...e, files: nextFiles, photos })
          }),
        })),
      updateFile: (estimateId, fileId, patch) =>
        set((state) => ({
          estimates: state.estimates.map((e) =>
            e.id === estimateId
              ? touch({
                  ...e,
                  files: (e.files ?? []).map((f) =>
                    f.id === fileId ? { ...f, ...patch } : f,
                  ),
                })
              : e,
          ),
        })),
      removeFile: (estimateId, fileId) =>
        set((state) => ({
          estimates: state.estimates.map((e) =>
            e.id === estimateId
              ? touch({
                  ...e,
                  files: (e.files ?? []).filter((f) => f.id !== fileId),
                  photos: e.photos.filter((p) => p.id !== fileId),
                })
              : e,
          ),
        })),
      duplicate: (id) => {
        const source = get().estimates.find((e) => e.id === id)
        if (!source) return undefined
        const copy = duplicateEstimate(source)
        set((state) => ({ estimates: [copy, ...state.estimates] }))
        return copy
      },
      removeEstimate: (id) =>
        set((state) => ({
          estimates: state.estimates.filter((e) => e.id !== id),
          deletedEstimates: { ...state.deletedEstimates, [id]: Date.now() },
        })),
    }),
    {
      name: 'hw-estimator-estimates',
      version: 26,
      migrate: (persisted) => {
        const state = persisted as EstimatesState
        if (state.deletedEstimates == null) {
          state.deletedEstimates = {}
        }
        if (state?.estimates) {
          state.estimates = state.estimates.map((e) => {
            const job = {
              ...e.job,
              jobType: e.job?.jobType ?? '',
              description: e.job?.description ?? '',
              notes: e.job?.notes ?? '',
            }
            const photos = e.photos ?? []
            const existingFiles = e.files ?? []
            const photoIdsInFiles = new Set(
              existingFiles
                .filter((f) => f.kind === 'photo')
                .map((f) => f.id),
            )
            const migratedFromPhotos: JobFile[] = photos
              .filter((p) => !photoIdsInFiles.has(p.id))
              .map((p) => ({
                id: p.id,
                name: p.name,
                mimeType: p.dataUrl.startsWith('data:image/')
                  ? p.dataUrl.slice(5, p.dataUrl.indexOf(';')) || 'image/jpeg'
                  : 'image/jpeg',
                dataUrl: p.dataUrl,
                kind: 'photo' as const,
                source: 'upload' as const,
                addedAt: p.addedAt,
                note: '',
              }))
            const files = [...existingFiles, ...migratedFromPhotos].map((f) => ({
              ...f,
              mimeType: f.mimeType ?? 'application/octet-stream',
              kind: f.kind ?? 'other',
              note: f.note ?? '',
              source: f.source ?? ('upload' as const),
            }))
            return {
            ...e,
            lineItems: (e.lineItems ?? []).map((li) => ({
              ...li,
              description: li.description ?? '',
              bidDescription: li.bidDescription ?? li.category ?? '',
              materialsPerSqFt: li.materialsPerSqFt ?? 0,
              hoursPer1000SqFt: li.hoursPer1000SqFt ?? 0,
              autoHours: li.autoHours ?? false,
              hoursPerStair: li.hoursPerStair ?? 0,
              autoStairHours: li.autoStairHours ?? false,
              autoMaterials: li.autoMaterials ?? false,
              aspectId: (() => {
                const raw = li.aspectId?.trim()
                if (raw) return raw
                const next = defaultAspectIdForCategory(li.category ?? '')
                return next || undefined
              })(),
            })),
            areas: (e.areas ?? []).map((a) => {
              const { quantity: _removedQty, ...rest } = a as typeof a & {
                quantity?: number
              }
              return {
                ...rest,
                jobType: rest.jobType ?? '',
                landingLength: rest.landingLength ?? 0,
                landingWidth: rest.landingWidth ?? 0,
              }
            }),
            areaHourlyRate: e.areaHourlyRate ?? 75,
            areaRates: (() => {
              const legacy = e.areaRates as
                | (AreaRates & { hoursPerSqFt?: number })
                | undefined
              const per100 =
                legacy?.hoursPer100SqFt ??
                (legacy?.hoursPerSqFt != null
                  ? legacy.hoursPerSqFt * 100
                  : 3)
              return {
                hoursPer100SqFt: per100,
                hoursPerStair: legacy?.hoursPerStair ?? 0.25,
                hoursPerLanding: legacy?.hoursPerLanding ?? 0.5,
              }
            })(),
            materials: (e.materials ?? []).map((m) => ({
              ...m,
              supplier: m.supplier ?? '',
              aspectId: (() => {
                const raw = m.aspectId?.trim()
                if (raw) return raw
                const next = defaultAspectIdForMaterial(m.category ?? '')
                return next || undefined
              })(),
            })),
            omittedMaterialIds: e.omittedMaterialIds ?? [],
            omittedCategoryKeys: e.omittedCategoryKeys ?? [],
            omittedAspectIds: e.omittedAspectIds ?? [],
            stairParts: e.stairParts ?? { ...EMPTY_STAIR_PARTS },
            floorOptions: e.floorOptions ?? [],
            acceptedFloorOptionId: e.acceptedFloorOptionId,
            acceptedFinishMaterialId: e.acceptedFinishMaterialId,
            bidFinishMaterialIds: e.bidFinishMaterialIds ?? [],
            jobAspects: ensureJobAspects(e.jobAspects),
            jobAspectGroups: e.jobAspectGroups ?? [],
            wasteFactor: e.wasteFactor ?? 10,
            weaves: e.weaves ?? 0,
            hoursPerWeave: e.hoursPerWeave ?? 2.5,
            complexity: e.complexity ?? 0,
            markupRate: 0,
            tripFee: 0,
            job,
            bid: migrateBid(e.bid),
            photos,
            files,
            acceptance: e.acceptance,
            lastFollowedUpAt: e.lastFollowedUpAt,
            followUpNote: e.followUpNote ?? '',
            extendedFollowUp: e.extendedFollowUp,
            futureNotes: e.futureNotes ?? '',
            syncVersion: e.syncVersion ?? 1,
            }
          })
        }
        return state
      },
    },
  ),
)
