import { useState } from 'react'
import type { Area, LineItem } from '../../types/estimate'
import type { CategoryDefault } from '../../types/settings'
import {
  formatHours,
  formatMoney,
  lineItemHours,
  lineItemMaterials,
  lineItemTotal,
  round2,
} from '../../services/calc'
import { laborPoolSqFtForScopedItem } from '../../services/materialPools'
import type { Settings } from '../../types/settings'
import { defaultAspectIdForCategory } from '../../services/jobAspects'
import { useUiStore } from '../../store/useUiStore'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DragHandle, SortableList, useRowSortable } from '../../ui/sortable'

/** Sentinel value for creating a blank custom line. */
const NEW_WORKSHEET_ITEM = '__new__'

interface WorksheetGridProps {
  lineItems: LineItem[]
  /** Settings worksheet categories available to pick when adding a line. */
  categories: CategoryDefault[]
  settings: Settings
  /** Job square footage used to auto-calculate per-sq-ft materials. */
  jobSquareFeet: number
  /** Total stair rises used for auto stair-rise labor lines. */
  stairRises: number
  areas: Area[]
  defaultJobType: string
  onChange: (id: string, patch: Partial<LineItem>) => void
  onRemove: (id: string) => void
  onReorder: (lineItems: LineItem[]) => void
  /** Pass category id to seed from Settings, or omit / undefined for a blank line. */
  onAdd: (categoryId?: string) => void
  /** Restores every line's hours to its Settings category default. */
  onResetHours: () => void
}

const cellInput =
  'w-full rounded-[3px] border border-cream/10 bg-dark/50 py-1 text-right text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30'

const pickerSelect =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

function CellNumber({
  value,
  onValueChange,
  step = 'any',
  prefix,
}: {
  value: number
  onValueChange: (v: number) => void
  step?: string
  prefix?: string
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
        min={0}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const next = e.target.value === '' ? 0 : Number(e.target.value)
          onValueChange(Number.isFinite(next) ? next : 0)
        }}
        className={`${cellInput} ${prefix ? 'pl-5 pr-2' : 'px-2'}`}
      />
    </div>
  )
}

/** Flat hours that produce the given line total at the item's rate. */
function hoursForLineTotal(
  item: LineItem,
  lineTotal: number,
  poolSqFt: number,
): number {
  const materials = lineItemMaterials(item, poolSqFt)
  const labor = Math.max(0, round2(lineTotal - materials))
  if (item.hourlyRate <= 0) return 0
  return round2(labor / item.hourlyRate)
}

function WorksheetRow({
  item,
  poolSqFt,
  stairRises,
  col,
  onChange,
  onRemove,
}: {
  item: LineItem
  poolSqFt: number
  stairRises: number
  col: (key: string) => boolean
  onChange: (id: string, patch: Partial<LineItem>) => void
  onRemove: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useRowSortable(item.id)

  const changeCategory = (category: string) => {
    onChange(item.id, {
      category,
      // Demolition categories still auto-tag; other tagging stays on seed/sync.
      aspectId: defaultAspectIdForCategory(category) || undefined,
    })
  }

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
        <input
          value={item.category}
          onChange={(e) => changeCategory(e.target.value)}
          className="w-full rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-sm text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
        />
      </td>
      {col('defaultHours') ? (
        <td className="w-28 px-3 py-1.5">
          <CellNumber
            value={
              item.autoHours || item.autoStairHours
                ? lineItemHours(item, poolSqFt, stairRises)
                : item.hours
            }
            onValueChange={(v) => {
              onChange(item.id, {
                hours: v,
                // Manual edit — stop auto sq-ft / stair scaling so the value sticks.
                autoHours: false,
                autoStairHours: false,
              })
            }}
          />
        </td>
      ) : null}
      <td className="w-28 px-3 py-1.5">
        <CellNumber
          prefix="$"
          value={lineItemTotal(item, poolSqFt, stairRises)}
          onValueChange={(v) => {
            onChange(item.id, {
              hours: hoursForLineTotal(item, v, poolSqFt),
              autoHours: false,
              autoStairHours: false,
            })
          }}
        />
      </td>
      <td className="w-12 px-2 py-1.5">
        <div className="flex items-center justify-end">
          <button
            title="Remove line"
            onClick={() => onRemove(item.id)}
            className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
          >
            ✕
          </button>
        </div>
      </td>
    </tr>
  )
}

export function WorksheetGrid({
  lineItems,
  categories,
  settings,
  jobSquareFeet,
  stairRises,
  areas,
  defaultJobType,
  onChange,
  onRemove,
  onReorder,
  onAdd,
  onResetHours,
}: WorksheetGridProps) {
  const [selectedId, setSelectedId] = useState('')
  // Mirror the Settings → Categories column visibility on the worksheet.
  const catHidden = useUiStore((s) => s.hiddenColumns.categories)
  const col = (key: string) => !catHidden?.[key]
  const optionalKeys = ['defaultHours']
  // drag + category + hours? + total + remove
  const emptyColSpan = 4 + optionalKeys.filter(col).length

  const poolSqFt = (item: LineItem) =>
    laborPoolSqFtForScopedItem(
      item,
      areas,
      defaultJobType,
      jobSquareFeet,
      settings,
    )

  const totalHours = lineItems.reduce(
    (sum, i) => sum + lineItemHours(i, poolSqFt(i), stairRises),
    0,
  )
  const totalCost = lineItems.reduce(
    (sum, i) => sum + lineItemTotal(i, poolSqFt(i), stairRises),
    0,
  )

  const addSelected = () => {
    if (!selectedId) return
    if (selectedId === NEW_WORKSHEET_ITEM) onAdd()
    else onAdd(selectedId)
    setSelectedId('')
  }

  return (
    <Card
      id="worksheet"
      title="Worksheet"
      variant="section"
      layout="split"
      collapsedSummary={
        <>
          {lineItems.length} lines · {formatHours(totalHours)} hrs ·{' '}
          {formatMoney(totalCost)}
        </>
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            title="Restore every line's hours to its default from Settings → Categories"
            onClick={onResetHours}
          >
            ↺ Reset hours
          </Button>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className={pickerSelect}
            aria-label="Add worksheet item"
          >
            <option value="">Add line…</option>
            <option value={NEW_WORKSHEET_ITEM}>New item…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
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
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-cream/10 text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <th className="w-8 px-1 py-2" aria-label="Reorder" />
              <th className="px-4 py-2 text-left font-medium">Category</th>
              {col('defaultHours') ? (
                <th className="px-3 py-2 text-right font-medium">Hours</th>
              ) : null}
              <th className="px-3 py-2 text-right font-medium">Line Total</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          {lineItems.length === 0 ? (
            <tbody>
              <tr>
                <td
                  colSpan={emptyColSpan}
                  className="px-3 py-10 text-center text-sm text-cream/30"
                >
                  No lines. Pick an item above to begin.
                </td>
              </tr>
            </tbody>
          ) : (
            <SortableList
              as="tbody"
              className="divide-y divide-cream/5"
              items={lineItems}
              onReorder={onReorder}
            >
              {lineItems.map((item) => (
                <WorksheetRow
                  key={item.id}
                  item={item}
                  poolSqFt={poolSqFt(item)}
                  stairRises={stairRises}
                  col={col}
                  onChange={onChange}
                  onRemove={onRemove}
                />
              ))}
            </SortableList>
          )}
          {lineItems.length > 0 ? (
            <tfoot className="border-t border-gold/30 bg-dark/40 font-semibold text-cream">
              <tr>
                <td
                  className="px-4 py-3 text-left text-[0.6rem] uppercase tracking-[0.15em] text-gold"
                  colSpan={2}
                >
                  Totals
                </td>
                {col('defaultHours') ? (
                  <td className="px-3 py-3 text-right">
                    {formatHours(totalHours)}
                  </td>
                ) : null}
                <td className="px-3 py-3 text-right text-gold">
                  {formatMoney(totalCost)}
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
