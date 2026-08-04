import type { Estimate, MaterialLine } from '../types/estimate'
import type { MaterialDef, Settings } from '../types/settings'
import { createDefaultBid } from './bidLines'
import {
  buildDefaultJobAspects,
  INSTALL_ASPECT_ID,
} from './jobAspects'
import { EMPTY_STAIR_PARTS } from './stairMaterials'
import { createId } from '../utils/id'
import { todayIso } from '../utils/date'

export interface FinishedJobInput {
  customer: {
    name: string
    address: string
    city: string
    state: string
    zip: string
    phone: string
    email: string
  }
  /** Job start (optional). */
  startDate: string
  /** Required completion date — puts the job in Finished. */
  completionDate: string
  squareFeet: number
  /** Contract / job price stored as materials on a summary line. */
  price: number
  /** Lumber description (also job.floorType). */
  lumber: string
  /** Finish product / system description. */
  finish: string
  jobType: string
  /** Optional catalog picks to attach as material lines. */
  lumberMaterialId?: string
  finishMaterialId?: string
}

function materialFromDef(def: MaterialDef): MaterialLine {
  return {
    id: createId('mat'),
    materialId: def.id,
    name: def.name,
    category: def.category,
    unit: def.unit,
    unitPrice: def.unitPrice,
    coverageSqFt: def.coverageSqFt,
    coats: def.coats > 0 ? def.coats : 1,
    widthIn: def.widthIn,
    supplier: def.supplier,
    autoQuantity: true,
    quantity: 0,
  }
}

/**
 * Builds a historical finished job (status `done`) for the Finished jobs list.
 * Price is stored as a single worksheet materials line so grand total matches.
 */
export function createFinishedJob(
  input: FinishedJobInput,
  settings: Settings,
): Estimate {
  const now = Date.now()
  const completionDate = input.completionDate.trim() || todayIso()
  const estimateDate = completionDate
  const price = Math.max(0, input.price)
  const squareFeet = Math.max(0, input.squareFeet)
  const lumber = input.lumber.trim()
  const finish = input.finish.trim()
  const jobType = input.jobType.trim() || 'Install'

  const materials: MaterialLine[] = []
  if (input.lumberMaterialId) {
    const def = settings.materialCatalog.find(
      (m) => m.id === input.lumberMaterialId,
    )
    if (def) materials.push(materialFromDef(def))
  }
  if (input.finishMaterialId) {
    const def = settings.materialCatalog.find(
      (m) => m.id === input.finishMaterialId,
    )
    if (def) materials.push(materialFromDef(def))
  }

  const notesParts = [
    lumber ? `Lumber: ${lumber}` : '',
    finish ? `Finish: ${finish}` : '',
    'Added as historical finished job',
  ].filter(Boolean)

  return {
    id: createId('est'),
    status: 'done',
    customer: {
      name: input.customer.name.trim(),
      address: input.customer.address.trim(),
      city: input.customer.city.trim(),
      state: input.customer.state.trim(),
      zip: input.customer.zip.trim(),
      phone: input.customer.phone.trim(),
      email: input.customer.email.trim(),
    },
    dates: {
      estimateDate,
      startDate: input.startDate.trim(),
      completionDate,
    },
    job: {
      jobType,
      squareFeet,
      floorType: lumber,
      description: finish
        ? `${jobType} · ${finish}`
        : `${jobType} (historical job)`,
      notes: notesParts.join('\n'),
    },
    lineItems: [
      {
        id: createId('li'),
        category: 'Historical job',
        description: 'Contract total for finished job',
        bidDescription: 'Job total',
        hours: 0,
        hoursPer1000SqFt: 0,
        autoHours: false,
        hoursPerStair: 0,
        autoStairHours: false,
        hourlyRate: settings.defaultHourlyRate,
        materials: price,
        materialsPerSqFt: 0,
        autoMaterials: false,
        aspectId: INSTALL_ASPECT_ID,
      },
    ],
    materials,
    stairParts: { ...EMPTY_STAIR_PARTS },
    floorOptions: [],
    acceptedFloorOptionId: undefined,
    acceptedFinishMaterialId: undefined,
    bidFinishMaterialIds: [],
    jobAspects: buildDefaultJobAspects(),
    jobAspectGroups: [],
    areas: [],
    areaHourlyRate: settings.defaultHourlyRate,
    areaRates: {
      hoursPer100SqFt: settings.hoursPer100SqFt,
      hoursPerStair: settings.hoursPerStair,
      hoursPerLanding: settings.hoursPerLanding,
    },
    wasteFactor: settings.wasteFactor,
    weaves: 0,
    hoursPerWeave: settings.hoursPerWeave,
    complexity: 0,
    // Keep price = contract total (no tax/markup on historical entry).
    taxRate: 0,
    markupRate: 0,
    minimumCharge: 0,
    tripFee: 0,
    bid: createDefaultBid(settings),
    photos: [],
    files: [],
    lastFollowedUpAt: undefined,
    followUpNote: '',
    extendedFollowUp: undefined,
    futureNotes: '',
    acceptance: undefined,
    createdAt: now,
    updatedAt: now,
    syncVersion: 1,
  }
}
