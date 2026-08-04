import { useMemo, useState } from 'react'
import { useSettingsStore } from '../../store/useSettingsStore'
import { Button } from '../../ui/Button'
import type { Settings } from '../../types/settings'
import { isFlooringLumber } from '../../services/lumber'

function CheckboxList({
  items,
  selected,
  onToggle,
  emptyLabel,
}: {
  items: Array<{ id: string; label: string; group?: string }>
  selected: Set<string>
  onToggle: (id: string, checked: boolean) => void
  emptyLabel: string
}) {
  if (items.length === 0) {
    return <p className="text-sm text-cream/30">{emptyLabel}</p>
  }

  const groups = new Map<string, typeof items>()
  for (const item of items) {
    const key = item.group ?? ''
    const list = groups.get(key) ?? []
    list.push(item)
    groups.set(key, list)
  }

  return (
    <div className="max-h-72 space-y-3 overflow-y-auto rounded-[4px] border border-cream/10 bg-dark/30 p-3">
      {[...groups.entries()].map(([group, groupItems]) => (
        <div key={group || 'default'}>
          {group ? (
            <p className="mb-1 text-[0.6rem] font-medium uppercase tracking-[0.16em] text-gold/80">
              {group}
            </p>
          ) : null}
          <ul className="space-y-1">
            {groupItems.map((item) => (
              <li key={item.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm text-cream/90 hover:bg-cream/5">
                  <input
                    type="checkbox"
                    checked={selected.has(item.id)}
                    onChange={(e) => onToggle(item.id, e.target.checked)}
                    className="rounded border-cream/20 bg-dark/50 text-gold focus:ring-gold/30"
                  />
                  <span>{item.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function JobTypeProfilesSection({ settings }: { settings: Settings }) {
  const updateJobTypeProfile = useSettingsStore((s) => s.updateJobTypeProfile)
  const [selectedJobType, setSelectedJobType] = useState(
    () => settings.jobTypes[0] ?? '',
  )

  const activeJobType = settings.jobTypes.includes(selectedJobType)
    ? selectedJobType
    : (settings.jobTypes[0] ?? '')

  const profile = useMemo(
    () =>
      (settings.jobTypeProfiles ?? []).find((p) => p.jobType === activeJobType) ?? {
        jobType: activeJobType,
        categoryIds: [],
        materialIds: [],
      },
    [settings.jobTypeProfiles, activeJobType],
  )

  const categoryItems = useMemo(
    () =>
      (settings.categories ?? []).map((cat) => ({
        id: cat.id,
        label: cat.name,
      })),
    [settings.categories],
  )

  const materialItems = useMemo(
    () =>
      (settings.materialCatalog ?? []).map((mat) => ({
        id: mat.id,
        label: mat.name,
        group:
          mat.category === 'lumber' && isFlooringLumber(mat)
            ? 'Lumber'
            : mat.category.replace(/_/g, ' '),
      })),
    [settings.materialCatalog],
  )

  const selectedCategories = useMemo(
    () => new Set(profile.categoryIds),
    [profile.categoryIds],
  )
  const selectedMaterials = useMemo(
    () => new Set(profile.materialIds),
    [profile.materialIds],
  )

  const setCategoryIds = (ids: string[]) => {
    if (!activeJobType) return
    updateJobTypeProfile(activeJobType, { categoryIds: ids })
  }

  const setMaterialIds = (ids: string[]) => {
    if (!activeJobType) return
    updateJobTypeProfile(activeJobType, { materialIds: ids })
  }

  const toggleCategory = (id: string, checked: boolean) => {
    const next = new Set(profile.categoryIds)
    if (checked) next.add(id)
    else next.delete(id)
    setCategoryIds([...next])
  }

  const toggleMaterial = (id: string, checked: boolean) => {
    const next = new Set(profile.materialIds)
    if (checked) next.add(id)
    else next.delete(id)
    setMaterialIds([...next])
  }

  if (settings.jobTypes.length === 0) {
    return (
      <p className="text-sm text-cream/30">
        Add at least one job type above to configure auto-load profiles.
      </p>
    )
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Job Type
          </label>
          <select
            value={activeJobType}
            onChange={(e) => setSelectedJobType(e.target.value)}
            className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
          >
            {settings.jobTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-cream/40">
          {profile.categoryIds.length} worksheet · {profile.materialIds.length}{' '}
          materials
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-cream">Worksheet Items</h4>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                className="!px-2 !py-1 text-xs"
                onClick={() =>
                  setCategoryIds((settings.categories ?? []).map((c) => c.id))
                }
              >
                All
              </Button>
              <Button
                variant="ghost"
                className="!px-2 !py-1 text-xs"
                onClick={() => setCategoryIds([])}
              >
                Clear
              </Button>
            </div>
          </div>
          <CheckboxList
            items={categoryItems}
            selected={selectedCategories}
            onToggle={toggleCategory}
            emptyLabel="No worksheet categories defined yet."
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-cream">Materials</h4>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                className="!px-2 !py-1 text-xs"
                onClick={() =>
                  setMaterialIds((settings.materialCatalog ?? []).map((m) => m.id))
                }
              >
                All
              </Button>
              <Button
                variant="ghost"
                className="!px-2 !py-1 text-xs"
                onClick={() => setMaterialIds([])}
              >
                Clear
              </Button>
            </div>
          </div>
          <CheckboxList
            items={materialItems}
            selected={selectedMaterials}
            onToggle={toggleMaterial}
            emptyLabel="No materials in the catalog yet."
          />
        </div>
      </div>
    </>
  )
}
