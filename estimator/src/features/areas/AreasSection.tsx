import type { Area, AreaType, LineItem } from '../../types/estimate'
import type { MaterialDef } from '../../types/settings'
import {
  areaFloorSqFt,
  formatHours,
  formatMoney,
  isNestedPatch,
  roundMoney,
} from '../../services/calc'
import { allocateAreaLaborHours } from '../../services/areaLaborAllocation'
import { stairPartCountsForArea } from '../../services/stairMaterials'
import { LumberPicker } from '../materials/LumberPicker'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

interface AreasSectionProps {
  areas: Area[]
  areaHourlyRate: number
  lineItems: LineItem[]
  jobSquareFeet: number
  jobTypes: string[]
  /** Estimate-wide job type used when an area's own type is unset. */
  defaultJobType: string
  materialCatalog: MaterialDef[]
  /** Accepted / materials flooring — used as the default patch lumber pick. */
  jobFlooringMaterialId?: string
  onAdd: (type: AreaType) => void
  onAddPatch: (parentId: string) => void
  onChange: (id: string, patch: Partial<Area>) => void
  onRemove: (id: string) => void
}

const typeLabel: Record<AreaType, string> = {
  room: 'Room',
  closet: 'Closet',
  staircase: 'Staircase',
}

const fieldInput =
  'w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-right text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30'

function MiniField({
  label,
  value,
  onValueChange,
  suffix,
  step = 'any',
}: {
  label: string
  value: number
  onValueChange: (v: number) => void
  suffix?: string
  step?: string
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[0.6rem] font-medium uppercase tracking-[0.12em] text-cream/40">
        {label}
      </span>
      <div className="relative">
        <input
          type="number"
          inputMode="decimal"
          step={step}
          min={0}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => {
            const next = e.target.value === '' ? 0 : Number(e.target.value)
            onValueChange(Number.isFinite(next) ? next : 0)
          }}
          className={`${fieldInput} ${suffix ? 'pr-8' : ''}`}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-cream/40">
            {suffix}
          </span>
        ) : null}
      </div>
    </label>
  )
}

function AreaCard({
  area,
  hours,
  rate,
  jobTypes,
  defaultJobType,
  materialCatalog,
  jobFlooringMaterialId = '',
  nested,
  onChange,
  onRemove,
}: {
  area: Area
  hours: number
  rate: number
  jobTypes: string[]
  defaultJobType: string
  materialCatalog: MaterialDef[]
  jobFlooringMaterialId?: string
  nested?: boolean
  onChange: (patch: Partial<Area>) => void
  onRemove: () => void
}) {
  const sqft = areaFloorSqFt(area)
  const cost = roundMoney(hours * rate)
  const isStair = area.type === 'staircase'
  const isPatch = Boolean(nested || isNestedPatch(area))
  const patchLumberId =
    area.lumberMaterialId?.trim() || jobFlooringMaterialId.trim()

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide ${
            isPatch ? 'bg-gold/25 text-gold' : 'bg-gold/15 text-gold'
          }`}
        >
          {isPatch ? 'Patch' : typeLabel[area.type]}
        </span>
        <input
          value={area.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="min-w-[8rem] flex-1 rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
        />
        {isPatch ? (
          <span
            className="rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-xs text-cream/60"
            title="Nested patches always use Patch sizing (lumber/install only)"
          >
            Patch
          </span>
        ) : (
          <select
            value={area.jobType}
            onChange={(e) => onChange({ jobType: e.target.value })}
            title="Job type for this area"
            className="rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-xs text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
          >
            <option value="">
              Job default{defaultJobType ? ` (${defaultJobType})` : ''}
            </option>
            {jobTypes.map((jt) => (
              <option key={jt} value={jt}>
                {jt}
              </option>
            ))}
          </select>
        )}
        <button
          title="Remove area"
          onClick={onRemove}
          className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {isStair ? (
          <>
            <MiniField
              label="Steps"
              value={area.steps}
              onValueChange={(v) => onChange({ steps: v })}
            />
            <MiniField
              label="Landings"
              value={area.landings}
              onValueChange={(v) => onChange({ landings: v })}
            />
            <MiniField
              label="Run length"
              suffix="ft"
              value={area.length}
              onValueChange={(v) => onChange({ length: v })}
            />
            <MiniField
              label="Run width"
              suffix="ft"
              value={area.width}
              onValueChange={(v) => onChange({ width: v })}
            />
            <MiniField
              label="Landing L"
              suffix="ft"
              value={area.landingLength ?? 0}
              onValueChange={(v) => onChange({ landingLength: v })}
            />
            <MiniField
              label="Landing W"
              suffix="ft"
              value={area.landingWidth ?? 0}
              onValueChange={(v) => onChange({ landingWidth: v })}
            />
            {(() => {
              const c = stairPartCountsForArea(area)
              return (
                <div className="col-span-2 rounded-[3px] border border-cream/10 bg-dark/40 px-2 py-1.5 text-xs text-cream/60 sm:col-span-4">
                  <span className="text-cream/40">Millwork:</span>{' '}
                  <span className="font-medium text-cream">
                    {c.treads} treads
                  </span>
                  {' · '}
                  <span className="font-medium text-cream">
                    {c.risers} risers
                  </span>
                  {' · '}
                  <span className="font-medium text-cream">
                    {c.bullnoses} bullnoses
                  </span>
                </div>
              )
            })()}
          </>
        ) : (
          <>
            <MiniField
              label="Length"
              suffix="ft"
              value={area.length}
              onValueChange={(v) => onChange({ length: v })}
            />
            <MiniField
              label="Width"
              suffix="ft"
              value={area.width}
              onValueChange={(v) => onChange({ width: v })}
            />
          </>
        )}
        <MiniField
          label="Complexity"
          suffix="%"
          value={area.complexity}
          onValueChange={(v) => onChange({ complexity: v })}
        />
      </div>

      {isPatch ? (
        <div className="mt-3 space-y-1 border-t border-cream/5 pt-2">
          <span className="text-[0.6rem] font-medium uppercase tracking-[0.12em] text-cream/40">
            Patch lumber
          </span>
          <LumberPicker
            catalog={materialCatalog}
            value={patchLumberId}
            onChange={(materialId) => onChange({ lumberMaterialId: materialId })}
            emptyLabel="Select lumber…"
            compact
          />
          <p className="text-[0.65rem] text-cream/35">
            {jobFlooringMaterialId && !area.lumberMaterialId?.trim()
              ? 'Using job flooring lumber. '
              : null}
            Lumber and adhesive size from this patch only ({formatHours(sqft)} sq
            ft).
          </p>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-cream/5 pt-2 text-xs text-cream/60">
        <span>
          <span className="text-cream/40">
            {isPatch ? 'Patch:' : isStair ? 'Surface:' : 'Area:'}
          </span>{' '}
          <span className="font-medium text-cream">
            {formatHours(sqft)} sq ft
          </span>
          {isPatch ? (
            <span className="text-cream/35"> · lumber / install only</span>
          ) : null}
          {isStair ? (
            <span className="text-cream/35"> · finishes / profile materials</span>
          ) : null}
        </span>
        <span>
          <span className="text-cream/40">Labor:</span>{' '}
          <span className="font-medium text-cream">{formatHours(hours)} hrs</span>
        </span>
        <span className="ml-auto font-semibold text-gold">
          {formatMoney(cost)}
        </span>
      </div>
    </div>
  )
}

export function AreasSection({
  areas,
  areaHourlyRate,
  lineItems,
  jobSquareFeet,
  jobTypes,
  defaultJobType,
  materialCatalog,
  jobFlooringMaterialId = '',
  onAdd,
  onAddPatch,
  onChange,
  onRemove,
}: AreasSectionProps) {
  const topLevel = areas.filter((a) => !a.parentId)
  const patchesByParent = new Map<string, Area[]>()
  for (const area of areas) {
    if (!area.parentId) continue
    const list = patchesByParent.get(area.parentId) ?? []
    list.push(area)
    patchesByParent.set(area.parentId, list)
  }
  const parentIds = new Set(topLevel.map((a) => a.id))
  const orphans = areas.filter(
    (a) => a.parentId && !parentIds.has(a.parentId),
  )

  const totalSqFt = topLevel.reduce((sum, a) => sum + areaFloorSqFt(a), 0)
  const hoursByArea = allocateAreaLaborHours(
    areas,
    lineItems,
    defaultJobType,
    jobSquareFeet,
  )
  const laborHours = [...hoursByArea.values()].reduce((sum, h) => sum + h, 0)
  const laborTotal = roundMoney(laborHours * areaHourlyRate)

  return (
    <Card
      id="areas"
      title="Areas & Measurements"
      variant="section"
      layout="split"
      description="Add rooms and set each room’s job type (Install, Refinish, etc.). That profile is added as a job aspect automatically. Mixed Install + Refinish rooms also show three bid prices. Nest a Patch under a room for repairs that need lumber without adding to that room’s floor total."
      action={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => onAdd('room')}>
            + Room
          </Button>
          <Button variant="secondary" onClick={() => onAdd('closet')}>
            + Closet
          </Button>
          <Button variant="secondary" onClick={() => onAdd('staircase')}>
            + Staircase
          </Button>
        </div>
      }
    >
      <div className="space-y-3 p-5">
        {topLevel.length === 0 && orphans.length === 0 ? (
          <p className="py-6 text-center text-sm text-cream/30">
            No areas yet. Add a room, closet, or staircase to measure the job.
          </p>
        ) : (
          <>
            {topLevel.map((area) => {
              const patches = patchesByParent.get(area.id) ?? []
              const isStair = area.type === 'staircase'
              return (
                <div
                  key={area.id}
                  className="rounded-[4px] border border-cream/10 bg-dark/30 p-3"
                >
                  <AreaCard
                    area={area}
                    hours={hoursByArea.get(area.id) ?? 0}
                    rate={areaHourlyRate}
                    jobTypes={jobTypes}
                    defaultJobType={defaultJobType}
                    materialCatalog={materialCatalog}
                    jobFlooringMaterialId={jobFlooringMaterialId}
                    onChange={(patch) => onChange(area.id, patch)}
                    onRemove={() => onRemove(area.id)}
                  />
                  {!isStair ? (
                    <div className="mt-3 space-y-2 border-t border-cream/10 pt-3">
                      {patches.map((patch) => (
                        <div
                          key={patch.id}
                          className="rounded-[4px] border border-gold/25 bg-dark/20 p-3"
                        >
                          <AreaCard
                            area={patch}
                            hours={hoursByArea.get(patch.id) ?? 0}
                            rate={areaHourlyRate}
                            jobTypes={jobTypes}
                            defaultJobType={defaultJobType}
                            materialCatalog={materialCatalog}
                            jobFlooringMaterialId={jobFlooringMaterialId}
                            nested
                            onChange={(p) => onChange(patch.id, p)}
                            onRemove={() => onRemove(patch.id)}
                          />
                        </div>
                      ))}
                      <Button
                        variant="ghost"
                        className="!px-2 !py-1 text-[0.65rem] uppercase tracking-[0.1em]"
                        onClick={() => onAddPatch(area.id)}
                      >
                        + Patch in {area.name || typeLabel[area.type]}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )
            })}
            {orphans.map((patch) => (
              <div
                key={patch.id}
                className="rounded-[4px] border border-gold/25 bg-dark/20 p-3"
              >
                <AreaCard
                  area={patch}
                  hours={hoursByArea.get(patch.id) ?? 0}
                  rate={areaHourlyRate}
                  jobTypes={jobTypes}
                  defaultJobType={defaultJobType}
                  materialCatalog={materialCatalog}
                  jobFlooringMaterialId={jobFlooringMaterialId}
                  nested
                  onChange={(p) => onChange(patch.id, p)}
                  onRemove={() => onRemove(patch.id)}
                />
              </div>
            ))}
          </>
        )}
      </div>

      {areas.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-gold/30 bg-dark/40 px-5 py-3 text-sm">
          <span className="text-[0.6rem] font-medium uppercase tracking-[0.15em] text-gold">
            Totals
          </span>
          <span className="text-cream/70">
            Floor Area:{' '}
            <span className="font-semibold text-cream">
              {formatHours(totalSqFt)} sq ft
            </span>
          </span>
          <span className="text-cream/70">
            Labor:{' '}
            <span className="font-semibold text-cream">
              {formatHours(laborHours)} hrs
            </span>
          </span>
          <span className="ml-auto font-semibold text-gold">
            {formatMoney(laborTotal)}
          </span>
        </div>
      ) : null}
    </Card>
  )
}
