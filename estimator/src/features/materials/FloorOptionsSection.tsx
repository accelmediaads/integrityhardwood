import { useMemo, useState } from 'react'
import type { Estimate, FloorOption } from '../../types/estimate'
import type { MaterialDef, Settings } from '../../types/settings'
import { formatMoney } from '../../services/calc'
import {
  canAcceptFloorOption,
  floorOptionLabel,
  hasFloorOptionCompare,
  resolveFloorOptionTotals,
} from '../../services/floorOptions'
import { resolveFinishChoices } from '../../services/finishOptions'
import {
  isFlooringLumber,
  lumberDisplayLabel,
  normalizeLumberMaterial,
} from '../../services/lumber'
import { createId } from '../../utils/id'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/inputs'

interface FloorOptionsSectionProps {
  estimate: Estimate
  settings: Settings
  onChange: (floorOptions: FloorOption[]) => void
  /** Apply chosen lumber to materials after the bid has been sent. */
  onAcceptOption?: (optionId: string) => void
  /** Apply chosen finish product to materials. */
  onAcceptFinish?: (materialId: string) => void
  /** Clear the chosen finish from materials. */
  onUnacceptFinish?: () => void
  /** Toggle which finishes appear on the customer bid. */
  onBidFinishChange?: (materialIds: string[]) => void
}

const pickerSelect =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

const gradeLabel = (grade: string) => (grade.trim() ? grade : 'Standard')

function speciesList(lumber: MaterialDef[]): string[] {
  const set = new Set<string>()
  for (const m of lumber) {
    const s = (m.species ?? '').trim()
    if (s) set.add(s)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

function gradesForSpecies(lumber: MaterialDef[], species: string): string[] {
  const set = new Set<string>()
  for (const m of lumber)
    if ((m.species ?? '') === species) set.add(m.grade ?? '')
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

function widthsForGrade(
  lumber: MaterialDef[],
  species: string,
  grade: string,
): number[] {
  const set = new Set<number>()
  for (const m of lumber)
    if ((m.species ?? '') === species && (m.grade ?? '') === grade)
      set.add(m.widthIn)
  return Array.from(set).sort((a, b) => a - b)
}

export function FloorOptionsSection({
  estimate,
  settings,
  onChange,
  onAcceptOption,
  onAcceptFinish,
  onUnacceptFinish,
  onBidFinishChange,
}: FloorOptionsSectionProps) {
  const options = estimate.floorOptions ?? []
  const catalog = settings.materialCatalog
  const lumberCatalog = catalog
    .filter((m) => m.category === 'lumber' && isFlooringLumber(m))
    .map((m) => normalizeLumberMaterial(m))

  const [lumSpecies, setLumSpecies] = useState('')
  const [lumGrade, setLumGrade] = useState('')
  const [lumWidth, setLumWidth] = useState('')

  const speciesOptions = speciesList(lumberCatalog)
  const gradeOptions = lumSpecies
    ? gradesForSpecies(lumberCatalog, lumSpecies)
    : []
  const widthOptions = lumSpecies
    ? widthsForGrade(lumberCatalog, lumSpecies, lumGrade)
    : []
  const lumberDef = lumberCatalog.find(
    (m) =>
      (m.species ?? '') === lumSpecies &&
      (m.grade ?? '') === lumGrade &&
      m.widthIn === Number(lumWidth),
  )

  const onSpeciesChange = (species: string) => {
    setLumSpecies(species)
    const grades = species ? gradesForSpecies(lumberCatalog, species) : []
    setLumGrade(grades[0] ?? '')
    setLumWidth('')
  }

  const addOption = () => {
    if (!lumberDef) return
    if (options.some((o) => o.materialId === lumberDef.id)) return
    onChange([
      ...options,
      {
        id: createId('fo'),
        materialId: lumberDef.id,
        label: lumberDisplayLabel(
          lumberDef.species ?? lumberDef.name,
          lumberDef.grade ?? '',
          lumberDef.widthIn,
        ),
      },
    ])
    setLumWidth('')
  }

  const updateOption = (id: string, patch: Partial<FloorOption>) => {
    onChange(options.map((o) => (o.id === id ? { ...o, ...patch } : o)))
  }

  const removeOption = (id: string) => {
    onChange(options.filter((o) => o.id !== id))
  }

  const resolved = resolveFloorOptionTotals(estimate, settings)
  const totalById = new Map(resolved.map((r) => [r.id, r.grandTotal]))
  const compareReady = hasFloorOptionCompare(estimate)
  const acceptEnabled = canAcceptFloorOption(estimate) && Boolean(onAcceptOption)
  const acceptedId = estimate.acceptedFloorOptionId

  const finishChoices = useMemo(
    () => resolveFinishChoices(estimate, settings),
    [estimate, settings],
  )
  const acceptedFinishId = estimate.acceptedFinishMaterialId
  const bidFinishIds = useMemo(
    () => new Set(estimate.bidFinishMaterialIds ?? []),
    [estimate.bidFinishMaterialIds],
  )

  const toggleBidFinish = (materialId: string) => {
    if (!onBidFinishChange) return
    const next = new Set(estimate.bidFinishMaterialIds ?? [])
    if (next.has(materialId)) next.delete(materialId)
    else next.add(materialId)
    onBidFinishChange(Array.from(next))
  }

  return (
    <Card
      id="floor-options"
      title="Floor Options"
      variant="section"
      description="Pick lumber products to compare on the customer bid. Use Accept on the option the customer chooses — that loads lumber into Materials and is required before the bid can be marked accepted. Choose a finish to load it into Materials with its job cost."
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <select
          value={lumSpecies}
          onChange={(e) => onSpeciesChange(e.target.value)}
          className={pickerSelect}
          title="Species"
        >
          <option value="">Add floor option…</option>
          {speciesOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={lumGrade}
          onChange={(e) => {
            setLumGrade(e.target.value)
            setLumWidth('')
          }}
          disabled={!lumSpecies || gradeOptions.length <= 1}
          className={`${pickerSelect} disabled:opacity-40`}
          title="Grade"
        >
          {gradeOptions.map((g) => (
            <option key={g || '__std'} value={g}>
              {gradeLabel(g)}
            </option>
          ))}
        </select>
        <select
          value={lumWidth}
          onChange={(e) => setLumWidth(e.target.value)}
          disabled={!lumSpecies}
          className={`${pickerSelect} disabled:opacity-40`}
          title="Width"
        >
          <option value="">Width…</option>
          {widthOptions.map((w) => (
            <option key={w} value={String(w)}>
              {w}"
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={addOption} disabled={!lumberDef}>
          + Add Option
        </Button>
      </div>

      {options.length === 0 ? (
        <p className="text-sm text-cream/30">
          No floor options yet. Add lumber products to compare (e.g. Red Oak vs
          Maple).
        </p>
      ) : (
        <div className="space-y-2">
          {options.map((option) => {
            const isAccepted = acceptedId === option.id
            const isOtherLocked = Boolean(acceptedId) && !isAccepted
            const canAccept =
              acceptEnabled && !isAccepted && estimate.status !== 'declined'
            return (
              <div
                key={option.id}
                className={`flex flex-wrap items-end gap-2 rounded-[4px] border p-3 transition ${
                  isAccepted
                    ? 'border-green-500/40 bg-green-500/10'
                    : isOtherLocked
                      ? 'border-cream/5 bg-dark/20 opacity-45'
                      : 'border-cream/10 bg-dark/30'
                }`}
              >
                <TextField
                  className="min-w-0 flex-1"
                  label="Label"
                  value={option.label ?? ''}
                  placeholder={floorOptionLabel(option, catalog)}
                  disabled={isOtherLocked}
                  onChange={(e) =>
                    updateOption(option.id, { label: e.target.value })
                  }
                />
                <div className="min-w-[7rem] pb-2 text-right">
                  <div className="text-[0.6rem] uppercase tracking-[0.12em] text-cream/40">
                    Total
                  </div>
                  <div
                    className={`font-display text-lg font-semibold ${
                      isOtherLocked ? 'text-cream/40' : 'text-gold'
                    }`}
                  >
                    {formatMoney(totalById.get(option.id) ?? 0)}
                  </div>
                </div>
                {onAcceptOption ? (
                  <Button
                    variant={isAccepted ? 'secondary' : 'primary'}
                    disabled={!canAccept}
                    title={
                      estimate.status === 'declined'
                        ? 'Cannot accept lumber on a declined bid'
                        : isAccepted
                          ? 'This lumber is already accepted'
                          : isOtherLocked
                            ? 'Accept this option to switch from the current choice'
                            : 'Load this lumber into Materials and mark the bid accepted'
                    }
                    onClick={() => onAcceptOption(option.id)}
                  >
                    {isAccepted ? 'Accepted' : 'Accept'}
                  </Button>
                ) : null}
                <button
                  type="button"
                  disabled={isOtherLocked}
                  onClick={() => removeOption(option.id)}
                  className="rounded px-2 py-2 text-sm text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  Remove
                </button>
              </div>
            )
          })}
        </div>
      )}

      {options.length === 1 ? (
        <p className="mt-3 text-xs text-cream/40">
          Add one more option to unlock a side-by-side comparison on the bid.
        </p>
      ) : null}
      {compareReady && !acceptedId ? (
        <p className="mt-3 text-xs text-cream/40">
          Bid will show these options side-by-side. Press Accept on the
          customer&apos;s choice to load lumber into Materials.
        </p>
      ) : null}
      {options.length > 0 && !acceptedId ? (
        <p className="mt-3 text-xs text-amber-300/80">
          Accept a lumber option before this bid can be marked accepted.
        </p>
      ) : null}
      {acceptedId ? (
        <p className="mt-3 text-xs text-green-400/80">
          Chosen lumber is on Materials (including adhesives and stair millwork
          for that species). You can Accept a different option to switch.
        </p>
      ) : null}

      <div className="mt-6 border-t border-cream/10 pt-5">
        <h3 className="text-[0.65rem] font-medium uppercase tracking-[0.2em] text-gold">
          Choose finish
        </h3>
        <p className="mt-1 text-xs text-cream/45">
          Check finishes to show on the customer bid. Select one to load it into
          Materials and swap companion sealers / worksheet coat lines for that
          finish system (waterborne, oil-based poly, or penetrating oil). Added
          price includes the topcoat plus system companions.
        </p>

        {finishChoices.length === 0 ? (
          <p className="mt-3 text-sm text-cream/30">
            No finish products in the catalog. Add finishes under Settings →
            Materials.
          </p>
        ) : (
          <div className="mt-3 max-h-64 space-y-1.5 overflow-auto pr-1">
            {finishChoices.map((choice) => {
              const isSelected = acceptedFinishId === choice.materialId
              const onBid = bidFinishIds.has(choice.materialId)
              return (
                <div
                  key={choice.materialId}
                  className={`flex flex-wrap items-center gap-3 rounded-[4px] border px-3 py-2.5 transition ${
                    isSelected
                      ? 'border-green-500/40 bg-green-500/10'
                      : onBid
                        ? 'border-gold/35 bg-gold/5'
                        : 'border-cream/10 bg-dark/30'
                  }`}
                >
                  <label
                    className="flex shrink-0 cursor-pointer items-center gap-2"
                    title="Show on customer bid"
                  >
                    <input
                      type="checkbox"
                      checked={onBid}
                      disabled={!onBidFinishChange}
                      onChange={() => toggleBidFinish(choice.materialId)}
                      className="h-4 w-4 accent-gold"
                      aria-label={`Show ${choice.name} on bid`}
                    />
                    <span className="text-[0.6rem] font-medium uppercase tracking-[0.12em] text-cream/45">
                      Bid
                    </span>
                  </label>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-cream">{choice.name}</div>
                    <div className="mt-0.5 text-[0.65rem] text-cream/40">
                      {formatMoney(choice.unitPrice)}/{choice.unit}
                      {choice.coats > 1 ? ` · ${choice.coats} coats` : ''}
                      {choice.finishKindLabel
                        ? ` · ${choice.finishKindLabel}`
                        : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[0.6rem] uppercase tracking-[0.12em] text-cream/40">
                      Added
                    </div>
                    <div
                      className={`font-display text-base font-semibold ${
                        isSelected ? 'text-green-400' : 'text-gold'
                      }`}
                    >
                      {formatMoney(choice.addedPrice)}
                    </div>
                  </div>
                  {onAcceptFinish ? (
                    <Button
                      variant={isSelected ? 'secondary' : 'primary'}
                      disabled={estimate.status === 'declined'}
                      onClick={() => {
                        if (isSelected) onUnacceptFinish?.()
                        else onAcceptFinish(choice.materialId)
                      }}
                    >
                      {isSelected ? 'Unselect' : 'Select'}
                    </Button>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
        {bidFinishIds.size > 0 && !acceptedFinishId ? (
          <p className="mt-3 text-xs text-cream/40">
            {bidFinishIds.size} finish
            {bidFinishIds.size === 1 ? '' : 'es'} will appear on the bid for the
            client.
          </p>
        ) : null}
        {acceptedFinishId ? (
          <p className="mt-3 text-xs text-green-400/80">
            Chosen finish is on Materials with its system companions. Worksheet
            coat lines match that finish system. Press Unselect to clear the
            topcoat, or Select a different finish to switch systems.
          </p>
        ) : null}
      </div>
    </Card>
  )
}
