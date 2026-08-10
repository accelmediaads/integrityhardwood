import { useMemo, useState } from 'react'
import { useSettingsStore } from '../../store/useSettingsStore'
import type {
  Estimate,
  JobAspect,
  JobAspectGroup,
  LineItem,
} from '../../types/estimate'
import type { Settings } from '../../types/settings'
import {
  formatMoney,
  lineItemTotal,
  totalStairRises,
} from '../../services/calc'
import { laborPoolSqFtForScopedItem } from '../../services/materialPools'
import { lineItemFromCategory } from '../../services/jobTypeProfile'
import {
  createJobAspect,
  createJobAspectGroup,
  DEMO_ASPECT_ID,
  ensureJobAspectGroups,
  ensureJobAspects,
  isJobTypeProfileAspectId,
  organizeAspectsForEditor,
  resolveAspectTotals,
  resolveScenarioTotals,
  STAIRCASE_ASPECT_ID,
  syncAspectGroupMembership,
} from '../../services/jobAspects'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { BulletTextArea } from '../../ui/BulletTextArea'
import { TextField } from '../../ui/inputs'
import {
  DragHandle,
  SortableList,
  useRowSortable,
  withContiguousSortOrder,
} from '../../ui/sortable'

const selectField =
  'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25'

const pickerSelect =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

interface JobAspectsSectionProps {
  estimate: Estimate
  onChange: (patch: {
    jobAspects?: JobAspect[]
    jobAspectGroups?: JobAspectGroup[]
    omittedAspectIds?: string[]
    omittedCategoryKeys?: string[]
    lineItems?: LineItem[]
  }) => void
}

/** Worksheet category names available to attach to an aspect. */
function worksheetItemNames(estimate: Estimate, categoryNames: string[]): string[] {
  const names = new Set<string>()
  // Prefer categories already on the worksheet (those carry real prices).
  for (const item of estimate.lineItems) {
    const trimmed = item.category.trim()
    if (trimmed) names.add(trimmed)
  }
  for (const name of categoryNames) {
    const trimmed = name.trim()
    if (trimmed) names.add(trimmed)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}

/** Floor sq ft used to size auto worksheet lines for option price labels. */
function estimateJobSquareFeet(estimate: Estimate): number {
  if (estimate.areas.length === 0) return estimate.job.squareFeet || 0
  const nonPatch = estimate.areas
    .filter((a) => !a.parentId)
    .reduce((sum, a) => sum + a.length * a.width, 0)
  if (nonPatch > 0) return nonPatch
  return estimate.areas.reduce((sum, a) => sum + a.length * a.width, 0)
}

/** Label for a worksheet category option, with current line total when present. */
function worksheetOptionLabel(
  name: string,
  estimate: Estimate,
  settings: Settings,
): string {
  const matching = estimate.lineItems.filter(
    (item) => item.category.trim() === name,
  )
  if (matching.length === 0) return name
  const jobSqFt = estimateJobSquareFeet(estimate)
  const stairRises = totalStairRises(estimate.areas)
  const total = matching.reduce((sum, item) => {
    const poolSqFt = laborPoolSqFtForScopedItem(
      item,
      estimate.areas,
      estimate.job.jobType,
      jobSqFt,
      settings,
    )
    return sum + lineItemTotal(item, poolSqFt, stairRises)
  }, 0)
  return `${name} · ${formatMoney(total)}`
}

/**
 * When an include row switches worksheet categories, retag matching labor lines
 * onto this aspect (and clear the previous category's tag on this aspect).
 */
function retagWorksheetInclude(
  lineItems: LineItem[],
  aspectId: string,
  previousCategory: string,
  nextCategory: string,
): LineItem[] {
  const prev = previousCategory.trim()
  const next = nextCategory.trim()
  if (prev === next) return lineItems
  return lineItems.map((item) => {
    const cat = item.category.trim()
    if (prev && cat === prev && item.aspectId === aspectId) {
      return { ...item, aspectId: undefined }
    }
    if (next && cat === next) {
      return { ...item, aspectId }
    }
    return item
  })
}

/**
 * Retag matching worksheet lines onto the aspect. If the category is not on
 * the worksheet yet, seed a priced line from Settings so the package amount
 * updates immediately.
 */
function applyWorksheetInclude(
  estimate: Estimate,
  settings: Settings,
  aspectId: string,
  previousCategory: string,
  nextCategory: string,
): { lineItems: LineItem[]; createdCategoryKey?: string } {
  const next = nextCategory.trim()
  let lineItems = retagWorksheetInclude(
    estimate.lineItems,
    aspectId,
    previousCategory,
    nextCategory,
  )
  if (!next) return { lineItems }

  const hasMatch = lineItems.some((item) => item.category.trim() === next)
  if (hasMatch) return { lineItems }

  const cat = settings.categories.find((c) => c.name.trim() === next)
  if (!cat) return { lineItems }

  const created = lineItemFromCategory(cat, settings)
  return {
    lineItems: [...lineItems, { ...created, aspectId }],
    createdCategoryKey: next.toLowerCase(),
  }
}

function AspectCard({
  aspect,
  groups,
  price,
  worksheetOptions,
  optionLabel,
  canRemove,
  onUpdate,
  onRemove,
  onAddInclude,
  onUpdateInclude,
  onRemoveInclude,
}: {
  aspect: JobAspect
  groups: JobAspectGroup[]
  price: number
  worksheetOptions: string[]
  optionLabel: (name: string) => string
  canRemove: boolean
  onUpdate: (id: string, patch: Partial<JobAspect>) => void
  onRemove: (id: string) => void
  onAddInclude: (aspectId: string, category: string) => void
  onUpdateInclude: (aspectId: string, index: number, value: string) => void
  onRemoveInclude: (aspectId: string, index: number) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useRowSortable(aspect.id)
  const [pendingCategory, setPendingCategory] = useState('')
  const selectedElsewhere = new Set(
    aspect.includes.map((item) => item.trim()).filter(Boolean),
  )
  const addableOptions = worksheetOptions.filter(
    (name) => !selectedElsewhere.has(name),
  )

  const commitPending = () => {
    const category = pendingCategory.trim()
    if (!category) return
    onAddInclude(aspect.id, category)
    setPendingCategory('')
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="rounded-[4px] border border-cream/10 bg-dark/40 p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[12rem] flex-1 space-y-2">
          <div className="flex items-start gap-1">
            <DragHandle
              attributes={attributes}
              listeners={listeners}
              className="mt-6"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <TextField
                label="Label"
                value={aspect.label}
                onChange={(e) =>
                  onUpdate(aspect.id, { label: e.target.value })
                }
                onBlur={() => {
                  const trimmed = aspect.label.trim()
                  if (trimmed !== aspect.label) {
                    onUpdate(aspect.id, { label: trimmed })
                  }
                }}
              />
              <BulletTextArea
                id={`${aspect.id}-bid-description`}
                label="Description"
                rows={3}
                minHeightClass="min-h-20"
                value={aspect.description}
                placeholder="Scope the customer sees under this package on the bid…"
                hint="Shown on the customer bid under this aspect’s label"
                onValueChange={(v) =>
                  onUpdate(aspect.id, { description: v })
                }
              />
            </div>
          </div>
          {groups.length > 0 ? (
            <div>
              <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                Group
              </label>
              <select
                className={selectField}
                value={aspect.groupId ?? ''}
                onChange={(e) =>
                  onUpdate(aspect.id, {
                    groupId: e.target.value || undefined,
                  })
                }
              >
                <option value="">Ungrouped</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-cream/60">
            <input
              type="checkbox"
              checked={aspect.optional}
              onChange={(e) =>
                onUpdate(aspect.id, {
                  optional: e.target.checked,
                  included: e.target.checked ? aspect.included : true,
                })
              }
              className="rounded border-cream/30"
            />
            Optional (customer may omit)
          </label>
        </div>
        <div className="flex flex-col items-end gap-2 pt-1">
          <div className="font-display text-lg font-semibold text-gold">
            {formatMoney(price)}
          </div>
          {aspect.optional ? (
            <label className="flex items-center gap-2 text-xs text-cream/60">
              <input
                type="checkbox"
                checked={aspect.included}
                onChange={(e) =>
                  onUpdate(aspect.id, {
                    included: e.target.checked,
                  })
                }
                className="rounded border-cream/30"
              />
              Included by default
            </label>
          ) : (
            <span className="text-[0.65rem] uppercase tracking-[0.14em] text-cream/40">
              Required
            </span>
          )}
          {canRemove ? (
            <button
              type="button"
              onClick={() => onRemove(aspect.id)}
              className="rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
            >
              Remove
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 border-t border-cream/10 pt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Worksheet items
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pendingCategory}
              onChange={(e) => setPendingCategory(e.target.value)}
              className={pickerSelect}
              aria-label="Worksheet item to add"
              disabled={addableOptions.length === 0}
            >
              <option value="">
                {addableOptions.length === 0
                  ? 'All worksheet items added'
                  : 'Choose worksheet item…'}
              </option>
              {addableOptions.map((name) => (
                <option key={name} value={name}>
                  {optionLabel(name)}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              className="!px-2 !py-1 text-[0.65rem] uppercase tracking-[0.1em]"
              onClick={commitPending}
              disabled={!pendingCategory.trim()}
            >
              + Add item
            </Button>
          </div>
        </div>
        {aspect.includes.length === 0 ? (
          <p className="text-xs text-cream/35">
            Tag worksheet labor categories to this package for pricing. Client
            copy lives in Bid description above.
          </p>
        ) : (
          <ul className="space-y-2">
            {aspect.includes.map((item, index) => {
              const trimmed = item.trim()
              const options = worksheetOptions.filter(
                (name) => name === trimmed || !selectedElsewhere.has(name),
              )
              const custom =
                trimmed && !worksheetOptions.includes(trimmed) ? trimmed : ''
              return (
                <li key={`${aspect.id}-inc-${index}`} className="flex gap-2">
                  <div className="flex-1">
                    <select
                      className={selectField}
                      value={trimmed}
                      aria-label="Worksheet item to include"
                      onChange={(e) =>
                        onUpdateInclude(aspect.id, index, e.target.value)
                      }
                    >
                      <option value="">Choose worksheet item…</option>
                      {custom ? (
                        <option value={custom}>
                          {optionLabel(custom)} (custom)
                        </option>
                      ) : null}
                      {options.map((name) => (
                        <option key={name} value={name}>
                          {optionLabel(name)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveInclude(aspect.id, index)}
                    className="shrink-0 rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-cream/40 transition hover:bg-cream/5 hover:text-red-300"
                    aria-label="Remove include item"
                  >
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}

function GroupSection({
  group,
  sectionAspects,
  groups,
  packages,
  worksheetOptions,
  optionLabel,
  aspectCount: _aspectCount,
  onUpdateGroup,
  onRemoveGroup,
  onAddAspect,
  onReorderAspects,
  onUpdateAspect,
  onRemoveAspect,
  onAddInclude,
  onUpdateInclude,
  onRemoveInclude,
}: {
  group: JobAspectGroup
  sectionAspects: JobAspect[]
  groups: JobAspectGroup[]
  packages: ReturnType<typeof resolveAspectTotals>
  worksheetOptions: string[]
  optionLabel: (name: string) => string
  aspectCount: number
  onUpdateGroup: (id: string, patch: Partial<JobAspectGroup>) => void
  onRemoveGroup: (id: string) => void
  onAddAspect: (groupId?: string) => void
  onReorderAspects: (next: JobAspect[]) => void
  onUpdateAspect: (id: string, patch: Partial<JobAspect>) => void
  onRemoveAspect: (id: string) => void
  onAddInclude: (aspectId: string, category: string) => void
  onUpdateInclude: (aspectId: string, index: number, value: string) => void
  onRemoveInclude: (aspectId: string, index: number) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useRowSortable(group.id)

  return (
    <section
      ref={setNodeRef}
      style={style}
      className="rounded-[4px] border border-cream/15 bg-dark/20 p-3"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-[10rem] flex-1 items-start gap-1">
          <DragHandle
            attributes={attributes}
            listeners={listeners}
            className="mt-6"
            label="Drag to reorder group"
          />
          <TextField
            className="min-w-0 flex-1"
            label="Group name"
            value={group.label}
            onChange={(e) => onUpdateGroup(group.id, { label: e.target.value })}
            onBlur={() => {
              const trimmed = group.label.trim()
              if (trimmed && trimmed !== group.label) {
                onUpdateGroup(group.id, { label: trimmed })
              }
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            className="!px-2 !py-1 text-[0.65rem] uppercase tracking-[0.1em]"
            onClick={() => onAddAspect(group.id)}
          >
            + Aspect
          </Button>
          <button
            type="button"
            onClick={() => onRemoveGroup(group.id)}
            className="rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
          >
            Remove group
          </button>
        </div>
      </div>
      {sectionAspects.length === 0 ? (
        <p className="text-xs text-cream/35">No aspects in this group yet.</p>
      ) : (
        <SortableList
          as="ul"
          className="space-y-3"
          items={sectionAspects}
          onReorder={onReorderAspects}
        >
          {sectionAspects.map((aspect) => (
            <AspectCard
              key={aspect.id}
              aspect={aspect}
              groups={groups}
              worksheetOptions={worksheetOptions}
              optionLabel={optionLabel}
              price={
                packages.aspects.find((r) => r.id === aspect.id)?.amount ?? 0
              }
              canRemove
              onUpdate={onUpdateAspect}
              onRemove={onRemoveAspect}
              onAddInclude={onAddInclude}
              onUpdateInclude={onUpdateInclude}
              onRemoveInclude={onRemoveInclude}
            />
          ))}
        </SortableList>
      )}
    </section>
  )
}

export function JobAspectsSection({
  estimate,
  onChange,
}: JobAspectsSectionProps) {
  const settings = useSettingsStore((s) => s.settings)
  const aspects = ensureJobAspects(estimate.jobAspects)
  const groups = ensureJobAspectGroups(estimate.jobAspectGroups)
  const packages = resolveAspectTotals(
    {
      ...estimate,
      jobAspects: aspects,
      jobAspectGroups: groups,
    },
    settings,
  )
  const scenarios = resolveScenarioTotals({
    ...estimate,
    jobAspects: aspects,
    jobAspectGroups: groups,
  })
  const sections = organizeAspectsForEditor(aspects, groups)
  const worksheetOptions = useMemo(
    () =>
      worksheetItemNames(
        estimate,
        settings.categories.map((c) => c.name),
      ),
    [estimate.lineItems, settings.categories],
  )
  const optionLabel = useMemo(
    () => (name: string) => worksheetOptionLabel(name, estimate, settings),
    [estimate, settings],
  )

  const commit = (
    nextAspects: JobAspect[],
    nextGroups: JobAspectGroup[] = groups,
    omittedAspectIds?: string[],
    lineItems?: LineItem[],
    omittedCategoryKeys?: string[],
  ) => {
    onChange({
      ...syncAspectGroupMembership(nextAspects, nextGroups),
      ...(omittedAspectIds != null ? { omittedAspectIds } : {}),
      ...(lineItems != null ? { lineItems } : {}),
      ...(omittedCategoryKeys != null ? { omittedCategoryKeys } : {}),
    })
  }

  const updateAspect = (
    id: string,
    patch: Partial<JobAspect>,
    lineItems?: LineItem[],
    omittedCategoryKeys?: string[],
  ) => {
    commit(
      aspects.map((a) => {
        if (a.id !== id) return a
        const next = { ...a, ...patch }
        if (!next.optional) next.included = true
        return next
      }),
      groups,
      undefined,
      lineItems,
      omittedCategoryKeys,
    )
  }

  const addAspect = (groupId?: string) => {
    commit([
      ...aspects,
      createJobAspect({ groupId: groupId || undefined }, aspects),
    ])
  }

  const removeAspect = (id: string) => {
    const nextAspects = aspects.filter((a) => a.id !== id)
    const shouldOmit =
      id === STAIRCASE_ASPECT_ID ||
      id === DEMO_ASPECT_ID ||
      isJobTypeProfileAspectId(id)
    const omittedAspectIds = shouldOmit
      ? [...new Set([...(estimate.omittedAspectIds ?? []), id])]
      : estimate.omittedAspectIds
    const lineItems = estimate.lineItems.map((item) =>
      item.aspectId === id ? { ...item, aspectId: undefined } : item,
    )
    commit(nextAspects, groups, omittedAspectIds, lineItems)
  }

  const addGroup = () => {
    const group = createJobAspectGroup({}, groups)
    commit(aspects, [...groups, group])
  }

  const updateGroup = (id: string, patch: Partial<JobAspectGroup>) => {
    commit(
      aspects,
      groups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    )
  }

  const removeGroup = (id: string) => {
    commit(
      aspects.map((a) =>
        a.groupId === id ? { ...a, groupId: undefined } : a,
      ),
      groups.filter((g) => g.id !== id),
    )
  }

  const addInclude = (aspectId: string, category: string) => {
    const aspect = aspects.find((a) => a.id === aspectId)
    const trimmed = category.trim()
    if (!aspect || !trimmed) return
    if (aspect.includes.some((item) => item.trim() === trimmed)) return
    const includes = [...aspect.includes.filter((item) => item.trim()), trimmed]
    const applied = applyWorksheetInclude(
      estimate,
      settings,
      aspectId,
      '',
      trimmed,
    )
    const omittedCategoryKeys = applied.createdCategoryKey
      ? (estimate.omittedCategoryKeys ?? []).filter(
          (k) => k !== applied.createdCategoryKey,
        )
      : undefined
    updateAspect(
      aspectId,
      { includes },
      applied.lineItems,
      omittedCategoryKeys,
    )
  }

  const updateInclude = (aspectId: string, index: number, value: string) => {
    const aspect = aspects.find((a) => a.id === aspectId)
    if (!aspect) return
    const previous = aspect.includes[index] ?? ''
    const includes = aspect.includes.map((item, i) =>
      i === index ? value : item,
    )
    const applied = applyWorksheetInclude(
      estimate,
      settings,
      aspectId,
      previous,
      value,
    )
    const omittedCategoryKeys = applied.createdCategoryKey
      ? (estimate.omittedCategoryKeys ?? []).filter(
          (k) => k !== applied.createdCategoryKey,
        )
      : undefined
    updateAspect(
      aspectId,
      { includes },
      applied.lineItems,
      omittedCategoryKeys,
    )
  }

  const removeInclude = (aspectId: string, index: number) => {
    const aspect = aspects.find((a) => a.id === aspectId)
    if (!aspect) return
    const removed = aspect.includes[index] ?? ''
    updateAspect(
      aspectId,
      {
        includes: aspect.includes.filter((_, i) => i !== index),
      },
      applyWorksheetInclude(estimate, settings, aspectId, removed, '')
        .lineItems,
    )
  }

  /** Rebuild global aspect order after dragging within one section. */
  const reorderSectionAspects = (
    sectionKey: string | null,
    nextSectionAspects: JobAspect[],
  ) => {
    const flat = sections.flatMap(({ group, aspects: sectionAspects }) => {
      const key = group?.id ?? null
      if (key === sectionKey) return nextSectionAspects
      return sectionAspects
    })
    commit(withContiguousSortOrder(flat))
  }

  const reorderGroups = (nextGroups: JobAspectGroup[]) => {
    commit(aspects, withContiguousSortOrder(nextGroups))
  }

  const ungrouped = sections.find((s) => s.group == null)?.aspects ?? []
  const groupedSections = sections.filter(
    (s): s is { group: JobAspectGroup; aspects: JobAspect[] } => s.group != null,
  )

  const aspectCardProps = {
    groups,
    worksheetOptions,
    optionLabel,
    canRemove: true,
    onUpdate: updateAspect,
    onRemove: removeAspect,
    onAddInclude: addInclude,
    onUpdateInclude: updateInclude,
    onRemoveInclude: removeInclude,
  }

  return (
    <Card
      id="job-aspects"
      title="Job aspects"
      variant="section"
      collapsedSummary={
        scenarios.showScenarioPricing
          ? `Install ${formatMoney(scenarios.installAloneTotal)} · Refinish ${formatMoney(scenarios.refinishAloneTotal)} · Both ${formatMoney(scenarios.combinedTotal)}`
          : packages.showAspectPricing
            ? `${aspects.length} package${aspects.length === 1 ? '' : 's'} · ${formatMoney(packages.fullScopeTotal)} full scope`
            : groups.length > 0
              ? `${groups.length} group${groups.length === 1 ? '' : 's'} · ${aspects.length} aspect${aspects.length === 1 ? '' : 's'}`
              : `${aspects.length} aspect${aspects.length === 1 ? '' : 's'}`
      }
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl text-sm text-cream/50">
          Job aspects are added automatically from each room&apos;s job type
          (and the overall job type). Extra types (like Clear Recoat on an Install
          job) are optional add-ons priced from their tagged labor and materials.
          Edit each aspect&apos;s bid description for what the customer sees.
          Demolition stays optional. Stairs get their own aspect when you add a
          staircase. Drag to reorder.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={addGroup}>
            + Add group
          </Button>
          <Button variant="secondary" onClick={() => addAspect()}>
            + Add aspect
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {groups.length === 0 ? (
          <SortableList
            as="ul"
            className="space-y-3"
            items={ungrouped}
            onReorder={(next) => reorderSectionAspects(null, next)}
          >
            {ungrouped.map((aspect) => (
              <AspectCard
                key={aspect.id}
                aspect={aspect}
                price={
                  packages.aspects.find((r) => r.id === aspect.id)?.amount ?? 0
                }
                {...aspectCardProps}
              />
            ))}
          </SortableList>
        ) : (
          <>
            <SortableList
              className="space-y-4"
              items={groupedSections.map((s) => s.group)}
              onReorder={reorderGroups}
            >
              {groupedSections.map(({ group, aspects: sectionAspects }) => (
                <GroupSection
                  key={group.id}
                  group={group}
                  sectionAspects={sectionAspects}
                  groups={groups}
                  packages={packages}
                  worksheetOptions={worksheetOptions}
                  optionLabel={optionLabel}
                  aspectCount={aspects.length}
                  onUpdateGroup={updateGroup}
                  onRemoveGroup={removeGroup}
                  onAddAspect={addAspect}
                  onReorderAspects={(next) =>
                    reorderSectionAspects(group.id, next)
                  }
                  onUpdateAspect={updateAspect}
                  onRemoveAspect={removeAspect}
                  onAddInclude={addInclude}
                  onUpdateInclude={updateInclude}
                  onRemoveInclude={removeInclude}
                />
              ))}
            </SortableList>

            {ungrouped.length > 0 ? (
              <section className="rounded-[4px] border border-cream/15 bg-dark/20 p-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-cream/45">
                    Ungrouped
                  </span>
                  <Button
                    variant="ghost"
                    className="!px-2 !py-1 text-[0.65rem] uppercase tracking-[0.1em]"
                    onClick={() => addAspect()}
                  >
                    + Aspect
                  </Button>
                </div>
                <SortableList
                  as="ul"
                  className="space-y-3"
                  items={ungrouped}
                  onReorder={(next) => reorderSectionAspects(null, next)}
                >
                  {ungrouped.map((aspect) => (
                    <AspectCard
                      key={aspect.id}
                      aspect={aspect}
                      price={
                        packages.aspects.find((r) => r.id === aspect.id)
                          ?.amount ?? 0
                      }
                      {...aspectCardProps}
                    />
                  ))}
                </SortableList>
              </section>
            ) : null}
          </>
        )}
      </div>

      {scenarios.showScenarioPricing ? (
        <div className="mt-4 space-y-1 border-t border-cream/10 pt-3 text-sm text-cream/70">
          {scenarios.scenarios.map((row) => (
            <div
              key={row.id}
              className={
                row.id === 'combined'
                  ? 'flex justify-between font-display text-base font-semibold text-gold'
                  : 'flex justify-between'
              }
            >
              <span>{row.label}</span>
              <span>{formatMoney(row.amount)}</span>
            </div>
          ))}
        </div>
      ) : packages.showAspectPricing ? (
        <div className="mt-4 space-y-1 border-t border-cream/10 pt-3 text-sm text-cream/70">
          <div className="flex justify-between">
            <span>Without optional work</span>
            <span>{formatMoney(packages.requiredOnlyTotal)}</span>
          </div>
          {packages.defaultPackageTotal !== packages.fullScopeTotal ? (
            <div className="flex justify-between">
              <span>Default package</span>
              <span>{formatMoney(packages.defaultPackageTotal)}</span>
            </div>
          ) : null}
          <div className="flex justify-between font-display text-base font-semibold text-gold">
            <span>Full scope</span>
            <span>{formatMoney(packages.fullScopeTotal)}</span>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-cream/40">
          {scenarios.installAreaIds.length > 0 ||
          scenarios.refinishAreaIds.length > 0
            ? 'Add both Install rooms and Refinish rooms in Areas to show Install / Refinish / Combined prices on the bid.'
            : 'Every job aspect appears on the bid with its package price. Add rooms with job types in Areas for optional packages.'}
        </p>
      )}
    </Card>
  )
}
