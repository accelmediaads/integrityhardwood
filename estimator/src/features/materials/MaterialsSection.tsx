import { useState } from 'react'
import type { Area, MaterialCategory, MaterialLine } from '../../types/estimate'
import type { MaterialDef, Settings } from '../../types/settings'
import { formatMoney } from '../../services/calc'
import {
  resolveMaterialLineCost,
  resolveMaterialLineQuantity,
} from '../../services/materialPools'
import { normalizeLumberMaterial, isFlooringLumber, lumberDisplayLabel } from '../../services/lumber'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DragHandle, SortableList, useRowSortable } from '../../ui/sortable'

interface MaterialsSectionProps {
  materials: MaterialLine[]
  catalog: MaterialDef[]
  areas: Area[]
  squareFeet: number
  /** Install-only sq ft; job-wide lumber & adhesives size against this. */
  installSquareFeet: number
  /** Nested patch sq ft; per-patch lumber uses each patch's own area. */
  patchSquareFeet: number
  wasteFactor: number
  defaultJobType: string
  settings: Settings
  onAdd: (def: MaterialDef) => void
  onUpdate: (id: string, patch: Partial<MaterialLine>) => void
  onRemove: (id: string) => void
  onReorder: (materials: MaterialLine[]) => void
}

const knownCategoryOrder: MaterialCategory[] = [
  'finish',
  'lumber',
  'adhesive',
  'abrasive',
  'other',
]

const knownCategoryLabels: Record<string, string> = {
  finish: 'Finishes',
  lumber: 'Lumber',
  adhesive: 'Adhesives',
  abrasive: 'Abrasives',
  other: 'Other',
}

function categoryLabelFor(category: string): string {
  return (
    knownCategoryLabels[category] ??
    category.charAt(0).toUpperCase() + category.slice(1)
  )
}

const pickerSelect =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

const numInput =
  'w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-right text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30'

function CellNumber({
  value,
  onValueChange,
  prefix,
  disabled,
  step = 'any',
  min = 0,
  emptyValue = 0,
}: {
  value: number
  onValueChange: (v: number) => void
  prefix?: string
  disabled?: boolean
  step?: string
  min?: number
  /** Value written when the field is cleared. */
  emptyValue?: number
}) {
  return (
    <div className="relative">
      {prefix ? (
        <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-cream/40">
          {prefix}
        </span>
      ) : null}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        disabled={disabled}
        value={Number.isFinite(value) ? value : emptyValue}
        onChange={(e) => {
          const next =
            e.target.value === '' ? emptyValue : Number(e.target.value)
          onValueChange(Number.isFinite(next) ? next : emptyValue)
        }}
        className={`${numInput} ${prefix ? 'pl-5' : ''} disabled:opacity-40`}
      />
    </div>
  )
}

function MaterialRow({
  line,
  quantity: qty,
  lineCost: cost,
  onUpdate,
  onRemove,
}: {
  line: MaterialLine
  quantity: number
  lineCost: number
  onUpdate: (id: string, patch: Partial<MaterialLine>) => void
  onRemove: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useRowSortable(line.id)
  const coverageBased = line.coverageSqFt > 0

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className="transition hover:bg-cream/5"
    >
      <td className="w-8 px-1 py-1.5 text-center">
        <DragHandle attributes={attributes} listeners={listeners} />
      </td>
      <td className="px-4 py-1.5">
        <div className="flex items-center gap-2">
          <span className="font-medium text-cream">{line.name}</span>
          {line.autoAdded ? (
            <span
              title="Auto-added adhesive for wide-plank lumber"
              className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-gold"
            >
              glue
            </span>
          ) : null}
          {line.stairAuto ? (
            <span
              title="Stair millwork from staircase areas"
              className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-gold"
            >
              {line.lumberPart && line.lumberPart !== 'flooring'
                ? line.lumberPart
                : 'stair'}
            </span>
          ) : null}
        </div>
        <div className="text-[0.65rem] text-cream/40">
          per {line.unit}
          {line.widthIn > 0 ? ` · ${line.widthIn}"` : ''}
          {line.supplier ? ` · ${line.supplier}` : ''}
        </div>
      </td>
      <td className="w-24 px-3 py-1.5">
        <CellNumber
          prefix="$"
          value={line.unitPrice}
          onValueChange={(v) => onUpdate(line.id, { unitPrice: v })}
        />
      </td>
      <td className="w-24 px-3 py-1.5">
        <CellNumber
          value={line.coverageSqFt}
          onValueChange={(v) => onUpdate(line.id, { coverageSqFt: v })}
        />
      </td>
      <td className="w-20 px-3 py-1.5">
        <CellNumber
          value={line.coats}
          step="1"
          disabled={!coverageBased}
          onValueChange={(v) => onUpdate(line.id, { coats: v })}
        />
      </td>
      <td className="w-16 px-3 py-1.5 text-center">
        <input
          type="checkbox"
          checked={line.autoQuantity && coverageBased}
          disabled={!coverageBased}
          onChange={(e) =>
            onUpdate(line.id, {
              autoQuantity: e.target.checked,
              quantity: e.target.checked ? line.quantity : qty,
            })
          }
          className="h-4 w-4 accent-gold disabled:opacity-30"
        />
      </td>
      <td className="w-24 px-3 py-1.5">
        {line.autoQuantity && coverageBased ? (
          <div className="text-right font-medium text-cream">{qty}</div>
        ) : (
          <CellNumber
            step="1"
            min={1}
            emptyValue={1}
            value={line.quantity > 0 ? line.quantity : 1}
            onValueChange={(v) =>
              onUpdate(line.id, { quantity: Math.max(1, v) })
            }
          />
        )}
      </td>
      <td className="w-24 px-3 py-1.5 text-right font-semibold text-cream">
        {formatMoney(cost)}
      </td>
      <td className="w-12 px-2 py-1.5 text-right">
        <button
          title="Remove material"
          onClick={() => onRemove(line.id)}
          className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
        >
          ✕
        </button>
      </td>
    </tr>
  )
}

export function MaterialsSection({
  materials,
  catalog,
  areas,
  squareFeet,
  installSquareFeet,
  patchSquareFeet,
  wasteFactor,
  defaultJobType,
  settings,
  onAdd,
  onUpdate,
  onRemove,
  onReorder,
}: MaterialsSectionProps) {
  const [selectedId, setSelectedId] = useState('')
  const [catalogQuery, setCatalogQuery] = useState('')

  const lineQty = (line: MaterialLine) =>
    resolveMaterialLineQuantity(
      line,
      areas,
      defaultJobType,
      squareFeet,
      installSquareFeet,
      patchSquareFeet,
      wasteFactor,
      settings,
    )

  const lineCostOf = (line: MaterialLine) =>
    resolveMaterialLineCost(
      line,
      areas,
      defaultJobType,
      squareFeet,
      installSquareFeet,
      patchSquareFeet,
      wasteFactor,
      settings,
    )

  const total = materials.reduce((sum, line) => sum + lineCostOf(line), 0)
  const hasInstallSplit =
    (installSquareFeet !== squareFeet || patchSquareFeet > 0) &&
    materials.some((l) => l.category === 'lumber' || l.category === 'adhesive')

  const query = catalogQuery.trim().toLowerCase()
  const matchesQuery = (m: MaterialDef) => {
    if (!query) return true
    const label =
      m.category === 'lumber' && isFlooringLumber(m)
        ? lumberDisplayLabel(m.species ?? m.name, m.grade ?? '', m.widthIn)
        : m.name
    return (
      label.toLowerCase().includes(query) ||
      m.name.toLowerCase().includes(query) ||
      m.category.toLowerCase().includes(query) ||
      (m.supplier ?? '').toLowerCase().includes(query) ||
      (m.species ?? '').toLowerCase().includes(query) ||
      (m.grade ?? '').toLowerCase().includes(query)
    )
  }

  const favorites = catalog
    .filter((m) => m.favorite)
    .map((m) =>
      m.category === 'lumber' && isFlooringLumber(m)
        ? normalizeLumberMaterial(m)
        : m,
    )
    .filter(matchesQuery)
    .sort((a, b) => {
      const an =
        a.category === 'lumber'
          ? lumberDisplayLabel(a.species ?? a.name, a.grade ?? '', a.widthIn)
          : a.name
      const bn =
        b.category === 'lumber'
          ? lumberDisplayLabel(b.species ?? b.name, b.grade ?? '', b.widthIn)
          : b.name
      return an.localeCompare(bn)
    })

  const favoriteIds = new Set(
    catalog.filter((m) => m.favorite).map((m) => m.id),
  )

  const catalogCategories = Array.from(
    new Set(catalog.map((m) => m.category)),
  ).filter((c) => c !== 'lumber')
  const orderedCategories = [
    ...knownCategoryOrder.filter((c) => catalogCategories.includes(c)),
    ...catalogCategories.filter((c) => !knownCategoryOrder.includes(c)),
  ]
  const grouped = orderedCategories
    .map((cat) => ({
      cat,
      items: catalog.filter(
        (m) =>
          m.category === cat &&
          matchesQuery(m) &&
          !favoriteIds.has(m.id),
      ),
    }))
    .filter((g) => g.items.length > 0)

  const favoriteLabel = (m: MaterialDef) =>
    m.category === 'lumber' && isFlooringLumber(m)
      ? lumberDisplayLabel(m.species ?? m.name, m.grade ?? '', m.widthIn)
      : m.name

  const addSelected = () => {
    const def = catalog.find((m) => m.id === selectedId)
    if (def) onAdd(def)
  }

  return (
    <Card
      id="materials"
      title="Materials"
      variant="section"
      layout="split"
      description={`Each room’s profile is calculated on its own sq ft, then added.${
        wasteFactor > 0 ? ` Includes ${wasteFactor}% waste.` : ''
      } Shared job costs once.${
        hasInstallSplit
          ? ` Lumber/glue from install/patch rooms (${installSquareFeet.toLocaleString('en-US')} sq ft${
              patchSquareFeet > 0
                ? `; patches ${patchSquareFeet.toLocaleString('en-US')} sq ft`
                : ''
            }).`
          : ''
      }`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={catalogQuery}
            onChange={(e) => {
              setCatalogQuery(e.target.value)
              setSelectedId('')
            }}
            placeholder="Search catalog…"
            aria-label="Search materials catalog"
            className="w-36 rounded-[4px] border border-cream/15 bg-dark/50 px-2.5 py-2 text-sm text-cream placeholder:text-cream/30 outline-none focus:border-gold focus:ring-2 focus:ring-gold/25 sm:w-44"
          />
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className={pickerSelect}
          >
            <option value="">Add material…</option>
            {favorites.length > 0 ? (
              <optgroup label="★ Favorites">
                {favorites.map((m) => (
                  <option key={m.id} value={m.id}>
                    {favoriteLabel(m)}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {grouped.map((g) => (
              <optgroup key={g.cat} label={categoryLabelFor(g.cat)}>
                {g.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <Button
            variant="secondary"
            onClick={addSelected}
            disabled={!selectedId}
          >
            + Add
          </Button>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="border-b border-cream/10 text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <th className="w-8 px-1 py-2" aria-label="Reorder" />
              <th className="px-4 py-2 text-left font-medium">Material</th>
              <th className="px-3 py-2 text-right font-medium">Unit $</th>
              <th className="px-3 py-2 text-right font-medium">Coverage</th>
              <th className="px-3 py-2 text-right font-medium">Coats</th>
              <th className="px-3 py-2 text-center font-medium">Auto</th>
              <th className="px-3 py-2 text-right font-medium">Qty</th>
              <th className="px-3 py-2 text-right font-medium">Cost</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          {materials.length === 0 ? (
            <tbody>
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-8 text-center text-sm text-cream/30"
                >
                  No materials yet. Pick from the catalog above to auto-calculate
                  quantities.
                </td>
              </tr>
            </tbody>
          ) : (
            <SortableList
              as="tbody"
              className="divide-y divide-cream/5"
              items={materials}
              onReorder={onReorder}
            >
              {materials.map((line) => (
                <MaterialRow
                  key={line.id}
                  line={line}
                  quantity={lineQty(line)}
                  lineCost={lineCostOf(line)}
                  onUpdate={onUpdate}
                  onRemove={onRemove}
                />
              ))}
            </SortableList>
          )}
          {materials.length > 0 ? (
            <tfoot className="border-t border-gold/30 bg-dark/40 font-semibold text-cream">
              <tr>
                <td
                  className="px-4 py-3 text-left text-[0.6rem] uppercase tracking-[0.15em] text-gold"
                  colSpan={7}
                >
                  Materials Total
                </td>
                <td className="px-3 py-3 text-right text-gold">
                  {formatMoney(total)}
                </td>
                <td />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </Card>
  )
}

