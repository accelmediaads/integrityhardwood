import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DataBackupCard } from '../features/settings/DataBackupCard'
import { PermissionsCard } from '../features/settings/PermissionsCard'
import { AcceptanceDefaultsSection } from '../features/settings/AcceptanceDefaultsSection'
import { JobTypeProfilesSection } from '../features/settings/JobTypeProfilesSection'
import { useSettingsStore } from '../store/useSettingsStore'
import { useUiStore, type TableId } from '../store/useUiStore'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { NumberField, TextField } from '../ui/inputs'
import { BulletTextArea } from '../ui/BulletTextArea'
import type {
  CategoryDefault,
  MaterialDef,
  Settings,
} from '../types/settings'
import { normalizeAcceptanceDefaults } from '../services/acceptanceForm'
import {
  distinctLumberValues,
  distinctLumberWidths,
  isFlooringLumber,
  LUMBER_SPECIES,
  normalizeLumberMaterial,
  stairPartMaterialId,
  type StairLumberPart,
} from '../services/lumber'
import { syncJobTypeProfiles } from '../data/defaultJobTypeProfiles'
import { CATALOG_SUPPLIER } from '../data/defaultMaterials'
import {
  FINISH_KIND_LABELS,
  FINISH_KINDS,
} from '../data/defaultFinishSystems'
import { formatPhoneNumber } from '../utils/phone'
import type { FinishKind } from '../types/settings'

const cellInput =
  'w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-right text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30'

/** In-card section divider (used when several topics share one settings card). */
function SettingsSubsection({
  title,
  description,
  action,
  bordered = true,
  children,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  bordered?: boolean
  children: React.ReactNode
}) {
  return (
    <div className={bordered ? 'border-t border-cream/10 pt-6' : ''}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-cream">{title}</h3>
          {description ? (
            <p className="mt-0.5 text-sm text-cream/50">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </div>
  )
}

function CatalogSectionShell({
  embedded,
  id,
  title,
  description,
  action,
  children,
}: {
  embedded?: boolean
  id?: string
  title: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  if (embedded) {
    return (
      <SettingsSubsection title={title} description={description} action={action}>
        {children}
      </SettingsSubsection>
    )
  }
  return (
    <Card id={id} title={title} description={description} action={action}>
      {children}
    </Card>
  )
}

interface ColumnDef {
  key: string
  label: string
}

/** Ordered column keys + default px widths used to build a resizable table. */
interface TableColSpec {
  key: string
  width: number
}

const MIN_COL_WIDTH = 56

/** Draggable handle on a header cell's right edge that resizes its column. */
function ResizeHandle({ table, colKey }: { table: TableId; colKey: string }) {
  const setColumnWidth = useUiStore((s) => s.setColumnWidth)
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const th = (e.target as HTMLElement).closest('th')
    if (!th) return
    const startX = e.clientX
    const startWidth = th.getBoundingClientRect().width
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(
        MIN_COL_WIDTH,
        Math.round(startWidth + (ev.clientX - startX)),
      )
      setColumnWidth(table, colKey, next)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }
  return (
    <span
      onPointerDown={onPointerDown}
      onClick={(e) => e.stopPropagation()}
      title="Drag to resize"
      className="absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none select-none bg-transparent transition hover:bg-gold/50"
    />
  )
}

/** <colgroup> that applies stored/default widths for a resizable table. */
function ResizableColGroup({
  table,
  cols,
}: {
  table: TableId
  cols: TableColSpec[]
}) {
  const widths = useUiStore((s) => s.columnWidths[table])
  return (
    <colgroup>
      {cols.map((c) => (
        <col key={c.key} style={{ width: widths?.[c.key] ?? c.width }} />
      ))}
    </colgroup>
  )
}

type SortDir = 1 | -1
interface MatSort {
  key: string
  dir: SortDir
}

const NUMERIC_MAT_KEYS = new Set([
  'unitPrice',
  'coverageSqFt',
  'coats',
  'widthIn',
])

function compareMaterials(a: MaterialDef, b: MaterialDef, key: string): number {
  if (key === 'autoApply') {
    return (a.autoApply ? 1 : 0) - (b.autoApply ? 1 : 0)
  }
  if (key === 'favorite') {
    return (a.favorite ? 1 : 0) - (b.favorite ? 1 : 0)
  }
  const av = (a as unknown as Record<string, unknown>)[key]
  const bv = (b as unknown as Record<string, unknown>)[key]
  if (NUMERIC_MAT_KEYS.has(key)) {
    return (Number(av) || 0) - (Number(bv) || 0)
  }
  return String(av ?? '').localeCompare(String(bv ?? ''))
}

const NUMERIC_CAT_KEYS = new Set([
  'defaultHours',
  'hoursPer1000SqFt',
  'hourlyRate',
  'materialsPerSqFt',
  'defaultMaterials',
])

function compareCategories(
  a: CategoryDefault,
  b: CategoryDefault,
  key: string,
): number {
  if (key === 'autoMaterials') {
    return (a.autoMaterials ? 1 : 0) - (b.autoMaterials ? 1 : 0)
  }
  if (key === 'autoHours') {
    return (a.autoHours ? 1 : 0) - (b.autoHours ? 1 : 0)
  }
  if (key === 'hourlyRate') {
    const av = a.hourlyRate ?? -1
    const bv = b.hourlyRate ?? -1
    return av - bv
  }
  if (key === 'name' || key === 'description') {
    const av = key === 'name' ? a.name : (a.description ?? '')
    const bv = key === 'name' ? b.name : (b.description ?? '')
    return av.localeCompare(bv)
  }
  const av = (a as unknown as Record<string, unknown>)[key]
  const bv = (b as unknown as Record<string, unknown>)[key]
  if (NUMERIC_CAT_KEYS.has(key)) {
    return (Number(av) || 0) - (Number(bv) || 0)
  }
  return String(av ?? '').localeCompare(String(bv ?? ''))
}

/** Clickable table header that toggles sort key/direction for the catalog. */
function SortableTh({
  label,
  sortKey,
  align = 'left',
  sort,
  onSort,
  title,
  resize,
}: {
  label: string
  sortKey: string
  align?: 'left' | 'right' | 'center'
  sort: MatSort | null
  onSort: (key: string) => void
  title?: string
  resize?: React.ReactNode
}) {
  const active = sort?.key === sortKey
  const alignCls =
    align === 'right'
      ? 'text-right'
      : align === 'center'
        ? 'text-center'
        : 'text-left'
  const justify =
    align === 'right'
      ? 'justify-end'
      : align === 'center'
        ? 'justify-center'
        : 'justify-start'
  return (
    <th className={`relative px-3 py-2 font-medium ${alignCls}`} title={title}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex w-full items-center gap-1 truncate uppercase tracking-[0.15em] transition hover:text-gold ${justify} ${
          active ? 'text-gold' : ''
        }`}
      >
        {label}
        <span
          className={`text-[0.6rem] ${active ? 'text-gold' : 'text-cream/20'}`}
        >
          {active ? (sort.dir === 1 ? '▲' : '▼') : '↕'}
        </span>
      </button>
      {resize}
    </th>
  )
}

const CATEGORY_COLUMNS: ColumnDef[] = [
  { key: 'defaultHours', label: 'Default Hours' },
  { key: 'hoursPer1000SqFt', label: 'Hrs / 1k ft²' },
  { key: 'autoHours', label: 'Per 1k ft²' },
  { key: 'hourlyRate', label: 'Rate' },
  { key: 'materialsPerSqFt', label: 'Mat $/ft²' },
  { key: 'defaultMaterials', label: 'Materials' },
]

/** Default widths (px) for every possible categories-table column. */
const CATEGORY_COL_WIDTHS: Record<string, number> = {
  name: 200,
  defaultHours: 120,
  hoursPer1000SqFt: 112,
  autoHours: 88,
  hourlyRate: 140,
  materialsPerSqFt: 112,
  defaultMaterials: 120,
  __actions: 112,
}

const MATERIAL_COLUMNS: ColumnDef[] = [
  { key: 'category', label: 'Category' },
  { key: 'unit', label: 'Unit' },
  { key: 'unitPrice', label: 'Unit $' },
  { key: 'coverageSqFt', label: 'Coverage' },
  { key: 'coats', label: 'Coats' },
  { key: 'finishKind', label: 'Finish system' },
  { key: 'widthIn', label: 'Width (in)' },
  { key: 'adhesiveId', label: 'Adhesive' },
  { key: 'supplier', label: 'Supplier' },
]

/** Default widths (px) for every possible materials-table column. */
const MATERIAL_COL_WIDTHS: Record<string, number> = {
  favorite: 44,
  name: 240,
  category: 140,
  unit: 96,
  unitPrice: 100,
  coverageSqFt: 108,
  coats: 84,
  finishKind: 140,
  widthIn: 96,
  adhesiveId: 150,
  supplier: 150,
  __actions: 48,
}

/** Ordered lumber-table columns with default widths. */
const LUMBER_TABLE_COLS: TableColSpec[] = [
  { key: 'favorite', width: 44 },
  { key: 'species', width: 160 },
  { key: 'grade', width: 150 },
  { key: 'widthIn', width: 104 },
  { key: 'unitPrice', width: 96 },
  { key: 'adhesiveId', width: 150 },
  { key: 'supplier', width: 150 },
  { key: '__actions', width: 48 },
]

/** Toggle catalog favorite (shown on estimate Favorites picker). */
function FavoriteStar({
  active,
  onToggle,
}: {
  active: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      title={active ? 'Remove from favorites' : 'Add to favorites'}
      aria-label={active ? 'Remove from favorites' : 'Add to favorites'}
      aria-pressed={active}
      onClick={onToggle}
      className={`rounded px-1.5 py-1 text-base leading-none transition ${
        active
          ? 'text-gold hover:text-gold-soft'
          : 'text-cream/25 hover:text-gold/70'
      }`}
    >
      {active ? '★' : '☆'}
    </button>
  )
}
function ColumnsMenu({
  table,
  columns,
}: {
  table: TableId
  columns: ColumnDef[]
}) {
  const hidden = useUiStore((s) => s.hiddenColumns[table])
  const toggleColumn = useUiStore((s) => s.toggleColumn)
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-xs font-medium uppercase tracking-[0.15em] text-cream/70 transition hover:border-gold/50 hover:text-gold [&::-webkit-details-marker]:hidden">
        Columns
        <span className="text-[0.6rem] transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-52 rounded-[4px] border border-cream/15 bg-dark p-2 shadow-xl shadow-black/40">
        {columns.map((c) => (
          <label
            key={c.key}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-cream transition hover:bg-cream/5"
          >
            <input
              type="checkbox"
              checked={!hidden?.[c.key]}
              onChange={() => toggleColumn(table, c.key)}
              className="h-4 w-4 accent-gold"
            />
            {c.label}
          </label>
        ))}
      </div>
    </details>
  )
}

/**
 * Searchable, sortable, scrollable catalog table wrapped in a Card. Rendered
 * once for the general Materials Catalog and once for the dedicated Lumber card;
 * `columns` controls which optional columns exist for that table.
 */
function MaterialCatalogCard({
  title,
  description,
  materials,
  tableId,
  columns,
  settings,
  adhesives,
  updateMaterialDef,
  removeMaterialDef,
  onAdd,
  addLabel,
  headerExtra,
  minWidthClass = 'min-w-[820px]',
  searchPlaceholder = 'Name, category, supplier, unit…',
  emptyLabel = 'materials',
  embedded = false,
}: {
  title: string
  description: string
  materials: MaterialDef[]
  tableId: TableId
  columns: ColumnDef[]
  settings: Settings
  adhesives: MaterialDef[]
  updateMaterialDef: (id: string, patch: Partial<MaterialDef>) => void
  removeMaterialDef: (id: string) => void
  onAdd: () => void
  addLabel: string
  headerExtra?: React.ReactNode
  minWidthClass?: string
  searchPlaceholder?: string
  emptyLabel?: string
  embedded?: boolean
}) {
  const hiddenColumns = useUiStore((s) => s.hiddenColumns)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<MatSort | null>(null)
  const onSort = (key: string) =>
    setSort((prev) =>
      prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    )
  const allowed = useMemo(() => new Set(columns.map((c) => c.key)), [columns])
  const show = (key: string) => allowed.has(key) && !hiddenColumns[tableId]?.[key]
  const resetColumnWidths = useUiStore((s) => s.resetColumnWidths)
  const hasCustomWidths = useUiStore(
    (s) => Object.keys(s.columnWidths[tableId] ?? {}).length > 0,
  )

  const colSpecs: TableColSpec[] = [
    { key: 'favorite', width: MATERIAL_COL_WIDTHS.favorite },
    { key: 'name', width: MATERIAL_COL_WIDTHS.name },
    ...columns
      .filter((c) => show(c.key))
      .map((c) => ({ key: c.key, width: MATERIAL_COL_WIDTHS[c.key] ?? 120 })),
    { key: '__actions', width: MATERIAL_COL_WIDTHS.__actions },
  ]

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = materials
    if (q) {
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          (m.supplier ?? '').toLowerCase().includes(q) ||
          m.unit.toLowerCase().includes(q),
      )
    }
    if (sort) {
      const { key, dir } = sort
      list = [...list].sort((a, b) => dir * compareMaterials(a, b, key))
    }
    return list
  }, [materials, search, sort])

  return (
    <CatalogSectionShell
      embedded={embedded}
      title={title}
      description={description}
      action={
        <div className="flex items-center gap-2">
          {hasCustomWidths ? (
            <button
              type="button"
              onClick={() => resetColumnWidths(tableId)}
              className="rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-xs font-medium uppercase tracking-[0.15em] text-cream/70 transition hover:border-gold/50 hover:text-gold"
              title="Reset column widths to defaults"
            >
              Reset widths
            </button>
          ) : null}
          <ColumnsMenu table={tableId} columns={columns} />
          <Button variant="secondary" onClick={onAdd}>
            {addLabel}
          </Button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        {headerExtra ?? <div />}
        <div className="w-full max-w-sm">
          <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Search
          </label>
          <div className="relative">
            <input
              type="search"
              value={search}
              placeholder={searchPlaceholder}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 pr-16 text-sm text-cream outline-none placeholder:text-cream/25 focus:border-gold focus:ring-1 focus:ring-gold/30"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-cream/40">
              {visible.length}/{materials.length}
            </span>
          </div>
        </div>
      </div>
      <div className="max-h-[32rem] overflow-auto rounded-[4px] border border-cream/10">
        <table className={`w-full table-fixed ${minWidthClass} text-sm`}>
          <ResizableColGroup table={tableId} cols={colSpecs} />
          <thead className="sticky top-0 z-10 border-b border-cream/10 bg-deep text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <SortableTh
                label="★"
                sortKey="favorite"
                align="center"
                sort={sort}
                onSort={onSort}
                title="Favorites — shown on estimates for quick add"
                resize={<ResizeHandle table={tableId} colKey="favorite" />}
              />
              <SortableTh
                label="Name"
                sortKey="name"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table={tableId} colKey="name" />}
              />
              {show('category') ? (
                <SortableTh
                  label="Category"
                  sortKey="category"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="category" />}
                />
              ) : null}
              {show('unit') ? (
                <SortableTh
                  label="Unit"
                  sortKey="unit"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="unit" />}
                />
              ) : null}
              {show('unitPrice') ? (
                <SortableTh
                  label="Unit $"
                  sortKey="unitPrice"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="unitPrice" />}
                />
              ) : null}
              {show('coverageSqFt') ? (
                <SortableTh
                  label="Coverage"
                  sortKey="coverageSqFt"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="coverageSqFt" />}
                />
              ) : null}
              {show('coats') ? (
                <SortableTh
                  label="Coats"
                  sortKey="coats"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="coats" />}
                />
              ) : null}
              {show('finishKind') ? (
                <SortableTh
                  label="Finish system"
                  sortKey="finishKind"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="finishKind" />}
                />
              ) : null}
              {show('widthIn') ? (
                <SortableTh
                  label="Width (in)"
                  sortKey="widthIn"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="widthIn" />}
                />
              ) : null}
              {show('adhesiveId') ? (
                <th className="relative px-3 py-2 text-left font-medium">
                  Adhesive
                  <ResizeHandle table={tableId} colKey="adhesiveId" />
                </th>
              ) : null}
              {show('supplier') ? (
                <SortableTh
                  label="Supplier"
                  sortKey="supplier"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="supplier" />}
                />
              ) : null}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/5">
            {visible.map((mat) => (
              <tr key={mat.id} className="transition hover:bg-cream/5">
                <td className="px-1 py-1.5 text-center">
                  <FavoriteStar
                    active={Boolean(mat.favorite)}
                    onToggle={() =>
                      updateMaterialDef(mat.id, { favorite: !mat.favorite })
                    }
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    value={mat.name}
                    onChange={(e) =>
                      updateMaterialDef(mat.id, { name: e.target.value })
                    }
                    className="w-full rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
                  />
                </td>
                {show('category') ? (
                  <td className="px-3 py-1.5">
                    <select
                      value={mat.category}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, { category: e.target.value })
                      }
                      className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm capitalize text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
                    >
                      {settings.materialCategories.map((c) => (
                        <option key={c} value={c} className="capitalize">
                          {c}
                        </option>
                      ))}
                      {mat.category &&
                      !settings.materialCategories.includes(mat.category) ? (
                        <option value={mat.category} className="capitalize">
                          {mat.category}
                        </option>
                      ) : null}
                    </select>
                  </td>
                ) : null}
                {show('unit') ? (
                  <td className="px-3 py-1.5">
                    <input
                      value={mat.unit}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, { unit: e.target.value })
                      }
                      className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
                    />
                  </td>
                ) : null}
                {show('unitPrice') ? (
                  <td className="w-24 px-3 py-1.5">
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={mat.unitPrice}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, {
                          unitPrice: Number(e.target.value) || 0,
                        })
                      }
                      className={cellInput}
                    />
                  </td>
                ) : null}
                {show('coverageSqFt') ? (
                  <td className="w-24 px-3 py-1.5">
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={mat.coverageSqFt}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, {
                          coverageSqFt: Number(e.target.value) || 0,
                        })
                      }
                      className={cellInput}
                    />
                  </td>
                ) : null}
                {show('coats') ? (
                  <td className="w-20 px-3 py-1.5">
                    <input
                      type="number"
                      step="1"
                      min={0}
                      value={mat.coats}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, {
                          coats: Number(e.target.value) || 0,
                        })
                      }
                      className={cellInput}
                    />
                  </td>
                ) : null}
                {show('finishKind') ? (
                  <td className="px-3 py-1.5">
                    <select
                      value={mat.finishKind ?? ''}
                      disabled={
                        !['finish', 'oil', 'sealer'].includes(
                          mat.category.trim().toLowerCase(),
                        )
                      }
                      onChange={(e) => {
                        const value = e.target.value as FinishKind | ''
                        updateMaterialDef(mat.id, {
                          finishKind: value || undefined,
                        })
                      }}
                      className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 disabled:opacity-30"
                    >
                      <option value="">—</option>
                      {FINISH_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {FINISH_KIND_LABELS[kind]}
                        </option>
                      ))}
                    </select>
                  </td>
                ) : null}
                {show('widthIn') ? (
                  <td className="w-20 px-3 py-1.5">
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={mat.widthIn}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, {
                          widthIn: Number(e.target.value) || 0,
                        })
                      }
                      className={cellInput}
                    />
                  </td>
                ) : null}
                {show('adhesiveId') ? (
                  <td className="px-3 py-1.5">
                    <select
                      value={mat.adhesiveId}
                      disabled={mat.category !== 'lumber'}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, {
                          adhesiveId: e.target.value,
                        })
                      }
                      className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 disabled:opacity-30"
                    >
                      <option value="">Default</option>
                      {adhesives.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </td>
                ) : null}
                {show('supplier') ? (
                  <td className="px-3 py-1.5">
                    <select
                      value={mat.supplier}
                      onChange={(e) =>
                        updateMaterialDef(mat.id, { supplier: e.target.value })
                      }
                      className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
                    >
                      <option value="">Unassigned</option>
                      {settings.suppliers.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      {mat.supplier &&
                      !settings.suppliers.includes(mat.supplier) ? (
                        <option value={mat.supplier}>{mat.supplier}</option>
                      ) : null}
                    </select>
                  </td>
                ) : null}
                <td className="w-12 px-2 py-1.5 text-right">
                  <button
                    onClick={() => removeMaterialDef(mat.id)}
                    className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={12}
                  className="px-3 py-6 text-center text-sm text-cream/30"
                >
                  {materials.length === 0
                    ? `No ${emptyLabel} yet. Add one to get started.`
                    : `No ${emptyLabel} match “${search}”.`}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </CatalogSectionShell>
  )
}

/** Worksheet category defaults — searchable, sortable, scrollable, resizable columns. */
function CategoriesCard({
  categories,
  columns,
  updateCategory,
  updateSettings,
  removeCategory,
  moveCategory,
  onAdd,
}: {
  categories: CategoryDefault[]
  columns: ColumnDef[]
  updateCategory: (id: string, patch: Partial<CategoryDefault>) => void
  updateSettings: (patch: Partial<Settings>) => void
  removeCategory: (id: string) => void
  moveCategory: (id: string, direction: -1 | 1) => void
  onAdd: () => void
}) {
  const tableId: TableId = 'categories'
  const hiddenColumns = useUiStore((s) => s.hiddenColumns)
  const resetColumnWidths = useUiStore((s) => s.resetColumnWidths)
  const hasCustomWidths = useUiStore(
    (s) => Object.keys(s.columnWidths[tableId] ?? {}).length > 0,
  )
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<MatSort | null>(null)
  const onSort = (key: string) =>
    setSort((prev) =>
      prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    )
  const allowed = useMemo(() => new Set(columns.map((c) => c.key)), [columns])
  const show = (key: string) => allowed.has(key) && !hiddenColumns[tableId]?.[key]

  const colSpecs: TableColSpec[] = [
    { key: 'name', width: CATEGORY_COL_WIDTHS.name },
    ...columns
      .filter((c) => show(c.key))
      .map((c) => ({ key: c.key, width: CATEGORY_COL_WIDTHS[c.key] ?? 120 })),
    { key: '__actions', width: CATEGORY_COL_WIDTHS.__actions },
  ]

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = categories
    if (q) {
      list = list.filter((c) => c.name.toLowerCase().includes(q))
    }
    if (sort) {
      const { key, dir } = sort
      list = [...list].sort((a, b) => dir * compareCategories(a, b, key))
    }
    return list
  }, [categories, search, sort])

  return (
    <Card
      id="worksheet-categories"
      title="Worksheet Categories"
      description="Worksheet lines seeded into new estimates. Check Per 1k ft² for size-based labor (install, sanding); leave unchecked for flat Default Hours on every job (office, drive). Leave rate blank to use the default hourly rate."
      action={
        <div className="flex items-center gap-2">
          {hasCustomWidths ? (
            <button
              type="button"
              onClick={() => resetColumnWidths(tableId)}
              className="rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-xs font-medium uppercase tracking-[0.15em] text-cream/70 transition hover:border-gold/50 hover:text-gold"
              title="Reset column widths to defaults"
            >
              Reset widths
            </button>
          ) : null}
          <ColumnsMenu table={tableId} columns={columns} />
          <Button variant="secondary" onClick={onAdd}>
            + Add Category
          </Button>
        </div>
      }
    >
      <div className="mb-5 flex flex-wrap items-end justify-end gap-4">
        <div className="w-full max-w-sm">
          <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Search
          </label>
          <div className="relative">
            <input
              type="search"
              value={search}
              placeholder="Category name…"
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 pr-16 text-sm text-cream outline-none placeholder:text-cream/25 focus:border-gold focus:ring-1 focus:ring-gold/30"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-cream/40">
              {visible.length}/{categories.length}
            </span>
          </div>
        </div>
      </div>
      <div className="max-h-[32rem] overflow-auto rounded-[4px] border border-cream/10">
        <table className="w-full min-w-[760px] table-fixed text-sm">
          <ResizableColGroup table={tableId} cols={colSpecs} />
          <thead className="sticky top-0 z-10 border-b border-cream/10 bg-deep text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <SortableTh
                label="Category"
                sortKey="name"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table={tableId} colKey="name" />}
              />
              {show('defaultHours') ? (
                <SortableTh
                  label="Default Hours"
                  sortKey="defaultHours"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  title="Flat hours when Per 1k ft² is off. For stair rise: hours per stair."
                  resize={<ResizeHandle table={tableId} colKey="defaultHours" />}
                />
              ) : null}
              {show('hoursPer1000SqFt') ? (
                <SortableTh
                  label="Hrs / 1k ft²"
                  sortKey="hoursPer1000SqFt"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  title="Labor hours per 1,000 square feet (when Per 1k ft² is checked)"
                  resize={
                    <ResizeHandle table={tableId} colKey="hoursPer1000SqFt" />
                  }
                />
              ) : null}
              {show('autoHours') ? (
                <SortableTh
                  label="Per 1k ft²"
                  sortKey="autoHours"
                  align="center"
                  sort={sort}
                  onSort={onSort}
                  title="Checked: scale hours from job sq ft. Unchecked: use Default Hours on every job."
                  resize={<ResizeHandle table={tableId} colKey="autoHours" />}
                />
              ) : null}
              {show('hourlyRate') ? (
                <SortableTh
                  label="Rate (blank = default)"
                  sortKey="hourlyRate"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={<ResizeHandle table={tableId} colKey="hourlyRate" />}
                />
              ) : null}
              {show('materialsPerSqFt') ? (
                <SortableTh
                  label="Mat $/ft²"
                  sortKey="materialsPerSqFt"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={
                    <ResizeHandle table={tableId} colKey="materialsPerSqFt" />
                  }
                />
              ) : null}
              {show('defaultMaterials') ? (
                <SortableTh
                  label="Materials"
                  sortKey="defaultMaterials"
                  align="right"
                  sort={sort}
                  onSort={onSort}
                  resize={
                    <ResizeHandle table={tableId} colKey="defaultMaterials" />
                  }
                />
              ) : null}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/5">
            {visible.map((cat) => {
              const index = categories.findIndex((c) => c.id === cat.id)
              return (
                <tr key={cat.id} className="transition hover:bg-cream/5">
                  <td className="px-3 py-1.5">
                    <input
                      value={cat.name}
                      onChange={(e) =>
                        updateCategory(cat.id, { name: e.target.value })
                      }
                      className="w-full rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
                    />
                  </td>
                  {show('defaultHours') ? (
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={
                          cat.autoStairHours
                            ? cat.hoursPerStair
                            : cat.defaultHours
                        }
                        disabled={!cat.autoStairHours && cat.autoHours}
                        title={
                          cat.autoStairHours
                            ? 'Hours per stair rise (× total rises on the job)'
                            : cat.autoHours
                              ? 'Using Per 1k ft² — uncheck that box to edit Default Hours'
                              : undefined
                        }
                        onChange={(e) => {
                          const v = Number(e.target.value) || 0
                          if (cat.autoStairHours) {
                            updateCategory(cat.id, { hoursPerStair: v })
                            updateSettings({ hoursPerStair: v })
                          } else {
                            updateCategory(cat.id, { defaultHours: v })
                          }
                        }}
                        className={`${cellInput} disabled:opacity-40`}
                      />
                    </td>
                  ) : null}
                  {show('hoursPer1000SqFt') ? (
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={cat.hoursPer1000SqFt}
                        disabled={cat.autoStairHours || !cat.autoHours}
                        title={
                          !cat.autoHours && !cat.autoStairHours
                            ? 'Check Per 1k ft² to use size-based hours'
                            : undefined
                        }
                        onChange={(e) =>
                          updateCategory(cat.id, {
                            hoursPer1000SqFt: Number(e.target.value) || 0,
                          })
                        }
                        className={`${cellInput} disabled:opacity-40`}
                      />
                    </td>
                  ) : null}
                  {show('autoHours') ? (
                    <td className="px-3 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={cat.autoHours}
                        disabled={cat.autoStairHours}
                        title="Checked: hours = Hrs / 1k ft² × job sq ft. Unchecked: use Default Hours on every job."
                        onChange={(e) =>
                          updateCategory(cat.id, {
                            autoHours: e.target.checked,
                            autoStairHours: e.target.checked
                              ? false
                              : cat.autoStairHours,
                          })
                        }
                        className="h-4 w-4 accent-gold disabled:opacity-40"
                      />
                    </td>
                  ) : null}
                  {show('hourlyRate') ? (
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        placeholder="default"
                        value={cat.hourlyRate ?? ''}
                        onChange={(e) =>
                          updateCategory(cat.id, {
                            hourlyRate:
                              e.target.value === ''
                                ? null
                                : Number(e.target.value) || 0,
                          })
                        }
                        className={`${cellInput} placeholder:text-cream/25`}
                      />
                    </td>
                  ) : null}
                  {show('materialsPerSqFt') ? (
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={cat.materialsPerSqFt}
                        onChange={(e) => {
                          const materialsPerSqFt = Number(e.target.value) || 0
                          updateCategory(cat.id, {
                            materialsPerSqFt,
                            autoMaterials: materialsPerSqFt > 0,
                          })
                        }}
                        className={cellInput}
                      />
                    </td>
                  ) : null}
                  {show('defaultMaterials') ? (
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={cat.defaultMaterials}
                        onChange={(e) =>
                          updateCategory(cat.id, {
                            defaultMaterials: Number(e.target.value) || 0,
                            autoMaterials: false,
                          })
                        }
                        className={cellInput}
                      />
                    </td>
                  ) : null}
                  <td className="px-2 py-1.5">
                    <div className="flex items-center justify-end gap-0.5">
                      <button
                        disabled={index <= 0}
                        onClick={() => moveCategory(cat.id, -1)}
                        className="rounded px-1.5 py-1 text-cream/40 transition hover:bg-cream/5 hover:text-gold disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        disabled={index < 0 || index >= categories.length - 1}
                        onClick={() => moveCategory(cat.id, 1)}
                        className="rounded px-1.5 py-1 text-cream/40 transition hover:bg-cream/5 hover:text-gold disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        onClick={() => removeCategory(cat.id)}
                        className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                      >
                        ✕
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={12}
                  className="px-3 py-6 text-center text-sm text-cream/30"
                >
                  {categories.length === 0
                    ? 'No categories yet. Add one to get started.'
                    : `No categories match “${search}”.`}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

const filterLabel =
  'mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold'
const filterControl =
  'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30'

function LumberFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label className={filterLabel}>{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={filterControl}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * Lumber catalog as a flat table with species, grade, and width columns.
 */
function LumberCard({
  lumber,
  settings,
  adhesives,
  updateMaterialDef,
  removeMaterialDef,
  onAdd,
  embedded = false,
}: {
  lumber: MaterialDef[]
  settings: Settings
  adhesives: MaterialDef[]
  updateMaterialDef: (id: string, patch: Partial<MaterialDef>) => void
  removeMaterialDef: (id: string) => void
  onAdd: () => void
  embedded?: boolean
}) {
  const [search, setSearch] = useState('')
  const [fSpecies, setFSpecies] = useState('')
  const [fGrade, setFGrade] = useState('')
  const [fWidth, setFWidth] = useState('')
  const [sort, setSort] = useState<MatSort | null>(null)
  const resetColumnWidths = useUiStore((s) => s.resetColumnWidths)
  const hasCustomWidths = useUiStore(
    (s) => Object.keys(s.columnWidths.lumber ?? {}).length > 0,
  )
  const onSort = (key: string) =>
    setSort((prev) =>
      prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    )

  const speciesOptions = useMemo(
    () => distinctLumberValues(lumber, 'species'),
    [lumber],
  )
  const gradeOptions = useMemo(
    () => distinctLumberValues(lumber, 'grade'),
    [lumber],
  )
  const widthOptions = useMemo(() => distinctLumberWidths(lumber), [lumber])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return lumber.filter((m) => {
      if (fSpecies && (m.species ?? '') !== fSpecies) return false
      if (fGrade && (m.grade ?? '') !== fGrade) return false
      if (fWidth && String(m.widthIn) !== fWidth) return false
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !(m.species ?? '').toLowerCase().includes(q) &&
        !(m.grade ?? '').toLowerCase().includes(q)
      )
        return false
      return true
    })
  }, [lumber, search, fSpecies, fGrade, fWidth])

  const visible = useMemo(() => {
    if (sort) {
      const { key, dir } = sort
      return [...filtered].sort((a, b) => dir * compareMaterials(a, b, key))
    }
    return [...filtered].sort(
      (a, b) =>
        (a.species ?? '').localeCompare(b.species ?? '') ||
        (a.grade ?? '').localeCompare(b.grade ?? '') ||
        a.widthIn - b.widthIn,
    )
  }, [filtered, sort])

  return (
    <CatalogSectionShell
      embedded={embedded}
      title="Lumber"
      description="Unfinished solid flooring by species, grade, and width. Widths over 4″ are typically glued down — set an adhesive per row to auto-add it to jobs using that lumber. Price is per sq ft. Star favorites for quick add on estimates."
      action={
        <div className="flex items-center gap-2">
          {hasCustomWidths ? (
            <button
              type="button"
              onClick={() => resetColumnWidths('lumber')}
              className="rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-xs font-medium uppercase tracking-[0.15em] text-cream/70 transition hover:border-gold/50 hover:text-gold"
              title="Reset column widths to defaults"
            >
              Reset widths
            </button>
          ) : null}
          <Button variant="secondary" onClick={onAdd}>
            + Add Lumber
          </Button>
        </div>
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <LumberFilter
          label="Species"
          value={fSpecies}
          options={speciesOptions}
          onChange={setFSpecies}
        />
        <LumberFilter
          label="Grade"
          value={fGrade}
          options={gradeOptions}
          onChange={setFGrade}
        />
        <div>
          <label className={filterLabel}>Width</label>
          <select
            value={fWidth}
            onChange={(e) => setFWidth(e.target.value)}
            className={filterControl}
          >
            <option value="">All</option>
            {widthOptions.map((w) => (
              <option key={w} value={String(w)}>
                {w}"
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={filterLabel}>Search</label>
          <input
            type="search"
            value={search}
            placeholder="Species, grade, width…"
            onChange={(e) => setSearch(e.target.value)}
            className={filterControl}
          />
        </div>
      </div>

      <div className="mb-3 text-xs text-cream/40">
        {visible.length} of {lumber.length} boards · {speciesOptions.length}{' '}
        species
      </div>

      <div className="max-h-[32rem] overflow-auto rounded-[4px] border border-cream/10">
        <table className="w-full min-w-[720px] table-fixed text-sm">
          <ResizableColGroup table="lumber" cols={LUMBER_TABLE_COLS} />
          <thead className="sticky top-0 z-10 border-b border-cream/10 bg-deep text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <SortableTh
                label="★"
                sortKey="favorite"
                align="center"
                sort={sort}
                onSort={onSort}
                title="Favorites — shown on estimates for quick add"
                resize={<ResizeHandle table="lumber" colKey="favorite" />}
              />
              <SortableTh
                label="Species"
                sortKey="species"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table="lumber" colKey="species" />}
              />
              <SortableTh
                label="Grade"
                sortKey="grade"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table="lumber" colKey="grade" />}
              />
              <SortableTh
                label="Width (in)"
                sortKey="widthIn"
                align="right"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table="lumber" colKey="widthIn" />}
              />
              <SortableTh
                label="$/ft²"
                sortKey="unitPrice"
                align="right"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table="lumber" colKey="unitPrice" />}
              />
              <th className="relative px-3 py-2 text-left font-medium">
                Adhesive
                <ResizeHandle table="lumber" colKey="adhesiveId" />
              </th>
              <SortableTh
                label="Supplier"
                sortKey="supplier"
                sort={sort}
                onSort={onSort}
                resize={<ResizeHandle table="lumber" colKey="supplier" />}
              />
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/5">
            {visible.map((mat) => (
              <tr key={mat.id} className="transition hover:bg-cream/5">
                <td className="px-1 py-1.5 text-center">
                  <FavoriteStar
                    active={Boolean(mat.favorite)}
                    onToggle={() =>
                      updateMaterialDef(mat.id, { favorite: !mat.favorite })
                    }
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    value={mat.species ?? mat.name}
                    placeholder="Species…"
                    onChange={(e) => {
                      const value = e.target.value
                      updateMaterialDef(mat.id, { species: value, name: value })
                    }}
                    className="w-full rounded-[3px] border border-transparent bg-transparent px-2 py-1 font-medium text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    value={mat.grade ?? ''}
                    placeholder="—"
                    onChange={(e) =>
                      updateMaterialDef(mat.id, { grade: e.target.value })
                    }
                    className="w-full rounded-[3px] border border-transparent bg-transparent px-2 py-1 text-cream outline-none hover:border-cream/10 focus:border-gold focus:bg-dark/50 focus:ring-1 focus:ring-gold/30"
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={mat.widthIn}
                    onChange={(e) =>
                      updateMaterialDef(mat.id, {
                        widthIn: Number(e.target.value) || 0,
                      })
                    }
                    className={cellInput}
                  />
                </td>
                <td className="px-3 py-1.5">
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={mat.unitPrice}
                    onChange={(e) =>
                      updateMaterialDef(mat.id, {
                        unitPrice: Number(e.target.value) || 0,
                      })
                    }
                    className={cellInput}
                  />
                </td>
                <td className="px-3 py-1.5">
                  <select
                    value={mat.adhesiveId}
                    onChange={(e) =>
                      updateMaterialDef(mat.id, {
                        adhesiveId: e.target.value,
                      })
                    }
                    className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
                  >
                    <option value="">Default</option>
                    {adhesives.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-1.5">
                  <select
                    value={mat.supplier}
                    onChange={(e) =>
                      updateMaterialDef(mat.id, { supplier: e.target.value })
                    }
                    className="w-full rounded-[3px] border border-cream/10 bg-dark/50 px-2 py-1 text-sm text-cream outline-none focus:border-gold focus:ring-1 focus:ring-gold/30"
                  >
                    <option value="">Unassigned</option>
                    {settings.suppliers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    {mat.supplier &&
                    !settings.suppliers.includes(mat.supplier) ? (
                      <option value={mat.supplier}>{mat.supplier}</option>
                    ) : null}
                  </select>
                </td>
                <td className="w-12 px-2 py-1.5 text-right">
                  <button
                    onClick={() => removeMaterialDef(mat.id)}
                    className="rounded px-1.5 py-1 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-8 text-center text-sm text-cream/30"
                >
                  {lumber.length === 0
                    ? 'No lumber yet. Add a board to get started.'
                    : 'No lumber matches the current filters.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </CatalogSectionShell>
  )
}

const STAIR_PART_COLUMNS: StairLumberPart[] = ['tread', 'riser', 'bullnose']

/**
 * Per-species tread, riser, and bullnose pricing used when staircases are
 * added to an estimate.
 */
function StairPartsCard({
  stairParts,
  updateMaterialDef,
  embedded = false,
}: {
  stairParts: MaterialDef[]
  updateMaterialDef: (id: string, patch: Partial<MaterialDef>) => void
  embedded?: boolean
}) {
  const bySpeciesPart = useMemo(() => {
    const map = new Map<string, Partial<Record<StairLumberPart, MaterialDef>>>()
    for (const species of LUMBER_SPECIES) map.set(species, {})
    for (const m of stairParts) {
      const species = (m.species ?? '').trim()
      const part = m.lumberPart as StairLumberPart | undefined
      if (!species || !part || !STAIR_PART_COLUMNS.includes(part)) continue
      const row = map.get(species) ?? {}
      row[part] = m
      map.set(species, row)
    }
    return map
  }, [stairParts])

  return (
    <CatalogSectionShell
      embedded={embedded}
      title="Stair Parts"
      description="Tread, riser, and bullnose pricing per wood species. When a staircase is added to an estimate, these pieces auto-calculate from steps and landings using the job's lumber species."
    >
      <div className="max-h-[24rem] overflow-auto rounded-[4px] border border-cream/10">
        <table className="w-full min-w-[520px] table-fixed text-sm">
          <thead className="sticky top-0 z-10 border-b border-cream/10 bg-deep text-[0.6rem] uppercase tracking-[0.15em] text-cream/40">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Species</th>
              <th className="px-3 py-2 text-right font-medium">Tread $</th>
              <th className="px-3 py-2 text-right font-medium">Riser $</th>
              <th className="px-3 py-2 text-right font-medium">Bullnose $</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/5">
            {LUMBER_SPECIES.map((species) => {
              const row = bySpeciesPart.get(species) ?? {}
              return (
                <tr key={species} className="transition hover:bg-cream/5">
                  <td className="px-3 py-1.5 font-medium text-cream">{species}</td>
                  {STAIR_PART_COLUMNS.map((part) => {
                    const mat = row[part]
                    const id = mat?.id ?? stairPartMaterialId(species, part)
                    return (
                      <td key={part} className="px-3 py-1.5">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={mat?.unitPrice ?? 0}
                          onChange={(e) =>
                            updateMaterialDef(id, {
                              unitPrice: Number(e.target.value) || 0,
                            })
                          }
                          className={cellInput}
                        />
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </CatalogSectionShell>
  )
}

export function SettingsScreen() {
  const settings = useSettingsStore((s) => s.settings)
  const updateSettings = useSettingsStore((s) => s.updateSettings)
  const updateCompany = useSettingsStore((s) => s.updateCompany)
  const addCategory = useSettingsStore((s) => s.addCategory)
  const updateCategory = useSettingsStore((s) => s.updateCategory)
  const removeCategory = useSettingsStore((s) => s.removeCategory)
  const moveCategory = useSettingsStore((s) => s.moveCategory)
  const addMaterialDef = useSettingsStore((s) => s.addMaterialDef)
  const updateMaterialDef = useSettingsStore((s) => s.updateMaterialDef)
  const removeMaterialDef = useSettingsStore((s) => s.removeMaterialDef)
  const addBidLine = useSettingsStore((s) => s.addBidLine)
  const updateBidLine = useSettingsStore((s) => s.updateBidLine)
  const removeBidLine = useSettingsStore((s) => s.removeBidLine)
  const resetToDefaults = useSettingsStore((s) => s.resetToDefaults)
  const [searchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const [tab, setTab] = useState<
    'company' | 'acceptance' | 'pricing' | 'job-types' | 'catalog' | 'access'
  >(
    requestedTab === 'sync' || requestedTab === 'access'
      ? 'access'
      : 'company',
  )

  useEffect(() => {
    if (requestedTab === 'sync' || requestedTab === 'access') setTab('access')
  }, [requestedTab])
  const adhesives = settings.materialCatalog.filter(
    (m) => m.category === 'adhesive',
  )
  const lumberMaterials = useMemo(
    () =>
      settings.materialCatalog
        .filter((m) => m.category === 'lumber' && isFlooringLumber(m))
        .map((m) => normalizeLumberMaterial(m)),
    [settings.materialCatalog],
  )
  const stairPartMaterials = useMemo(
    () =>
      settings.materialCatalog.filter(
        (m) => m.category === 'lumber' && m.lumberPart && m.lumberPart !== 'flooring',
      ),
    [settings.materialCatalog],
  )
  const nonLumberMaterials = useMemo(
    () => settings.materialCatalog.filter((m) => m.category !== 'lumber'),
    [settings.materialCatalog],
  )
  const acceptanceDefaults = normalizeAcceptanceDefaults(
    settings.acceptanceDefaults,
  )

  const onLogoChange = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => updateCompany({ logo: String(reader.result) })
    reader.readAsDataURL(file)
  }

  const tabs: Array<{
    id: typeof tab
    label: string
  }> = [
    { id: 'company', label: 'Company & Bid' },
    { id: 'acceptance', label: 'Acceptance' },
    { id: 'pricing', label: 'Pricing & Labor' },
    { id: 'job-types', label: 'Job Types' },
    { id: 'catalog', label: 'Catalog' },
    { id: 'access', label: 'Backup & Access' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <span className="tag">Configuration</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream">
            Settings
          </h1>
          <p className="mt-1 text-sm text-cream/50">
            Defaults used when starting a new estimate.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            if (
              window.confirm(
                'Reset all settings to defaults? Existing estimates are not affected.',
              )
            ) {
              resetToDefaults()
            }
          }}
        >
          Reset to Defaults
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-cream/10 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-[4px] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition ${
              tab === t.id
                ? 'bg-gold/20 text-gold'
                : 'text-cream/50 hover:bg-cream/5 hover:text-cream/80'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'access' ? (
        <>
          <PermissionsCard />
          <DataBackupCard />
        </>
      ) : null}

      {tab === 'company' ? (
      <Card
        id="company-and-bid"
        title="Company & Bid"
        description="Business info for the bid header and default terms printed on every estimate."
      >
        <div className="grid gap-3 md:grid-cols-2">
          <TextField
            label="Business Name"
            value={settings.company.name}
            onChange={(e) => updateCompany({ name: e.target.value })}
          />
          <TextField
            label="License #"
            value={settings.company.license}
            onChange={(e) => updateCompany({ license: e.target.value })}
          />
          <TextField
            className="md:col-span-2"
            label="Address"
            value={settings.company.address}
            onChange={(e) => updateCompany({ address: e.target.value })}
          />
          <div className="grid grid-cols-6 gap-3 md:col-span-2">
            <TextField
              className="col-span-3"
              label="City"
              value={settings.company.city}
              onChange={(e) => updateCompany({ city: e.target.value })}
            />
            <TextField
              className="col-span-1"
              label="State"
              value={settings.company.state}
              onChange={(e) => updateCompany({ state: e.target.value })}
            />
            <TextField
              className="col-span-2"
              label="ZIP"
              value={settings.company.zip}
              onChange={(e) => updateCompany({ zip: e.target.value })}
            />
          </div>
          <TextField
            label="Phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={formatPhoneNumber(settings.company.phone)}
            onChange={(e) =>
              updateCompany({ phone: formatPhoneNumber(e.target.value) })
            }
          />
          <TextField
            label="Email"
            type="email"
            value={settings.company.email}
            onChange={(e) => updateCompany({ email: e.target.value })}
          />
          <div className="md:col-span-2">
            <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
              Logo
            </label>
            <div className="flex items-center gap-4">
              {settings.company.logo ? (
                <img
                  src={settings.company.logo}
                  alt="Logo preview"
                  className="h-14 w-14 rounded-[4px] border border-cream/15 object-contain"
                />
              ) : null}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => onLogoChange(e.target.files?.[0])}
                className="text-sm text-cream/60 file:mr-3 file:rounded-[4px] file:border-0 file:bg-gold/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:uppercase file:tracking-wide file:text-gold hover:file:bg-gold/25"
              />
              {settings.company.logo ? (
                <Button
                  variant="ghost"
                  className="text-red-400"
                  onClick={() => updateCompany({ logo: '' })}
                >
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <SettingsSubsection
          title="Bid Lines"
          description="Default scope lines seeded into new estimates. Each line has a title and optional description — the total is shown separately."
          action={
            <Button variant="secondary" onClick={addBidLine}>
              + Add Bid Line
            </Button>
          }
        >
          {settings.bidLines.length === 0 ? (
            <p className="text-sm text-cream/30">
              No bid lines yet. Add one to define what appears on customer bids.
            </p>
          ) : (
            <div className="space-y-2">
              {settings.bidLines.map((line) => (
                <div
                  key={line.id}
                  className="space-y-2 rounded-[4px] border border-cream/10 bg-dark/30 p-3"
                >
                  <div className="flex flex-wrap items-end gap-2">
                    <TextField
                      className="min-w-0 flex-1"
                      label="Title"
                      value={line.title}
                      onChange={(e) =>
                        updateBidLine(line.id, { title: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => removeBidLine(line.id)}
                      className="rounded px-2 py-2 text-sm text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                  <BulletTextArea
                    label="Description"
                    rows={2}
                    minHeightClass="min-h-16"
                    value={line.description}
                    placeholder="Optional scope details"
                    onValueChange={(v) =>
                      updateBidLine(line.id, { description: v })
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </SettingsSubsection>
        <SettingsSubsection title="Bid Terms">
          <BulletTextArea
            value={settings.bidTerms}
            onValueChange={(v) => updateSettings({ bidTerms: v })}
          />
        </SettingsSubsection>
      </Card>
      ) : null}

      {tab === 'acceptance' ? (
        <AcceptanceDefaultsSection
          value={acceptanceDefaults}
          onChange={(next) => updateSettings({ acceptanceDefaults: next })}
        />
      ) : null}

      {tab === 'pricing' ? (
      <Card
        id="pricing-and-labor"
        title="Pricing & Labor"
        description="Defaults applied to each new estimate; can be overridden per estimate."
      >
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <NumberField
            label="Hourly Rate"
            prefix="$"
            value={settings.defaultHourlyRate}
            min={0}
            onValueChange={(v) => updateSettings({ defaultHourlyRate: v })}
          />
          <NumberField
            label="Tax (materials)"
            suffix="%"
            value={settings.taxRate}
            min={0}
            onValueChange={(v) => updateSettings({ taxRate: v })}
          />
          <NumberField
            label="Minimum"
            prefix="$"
            value={settings.minimumCharge}
            min={0}
            onValueChange={(v) => updateSettings({ minimumCharge: v })}
          />
        </div>
        <SettingsSubsection
          title="Area Labor Rates"
          description="Hours generated per measured area. Stair rise uses Hours / Stair × total rises (same value as the stair rise category). Per-area complexity % is applied on top; job complexity and weave hours are set on each estimate under Adjustments."
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <NumberField
              label="Hours / 100 Sq Ft"
              suffix="hrs"
              value={settings.hoursPer100SqFt}
              min={0}
              onValueChange={(v) => updateSettings({ hoursPer100SqFt: v })}
            />
            <NumberField
              label="Hours / Stair"
              suffix="hrs"
              value={settings.hoursPerStair}
              min={0}
              onValueChange={(v) => {
                updateSettings({ hoursPerStair: v })
                const stairCat = settings.categories.find(
                  (c) => c.id === 'cat_stair_rise' || c.autoStairHours,
                )
                if (stairCat) {
                  updateCategory(stairCat.id, { hoursPerStair: v })
                }
              }}
            />
            <NumberField
              label="Hours / Landing"
              suffix="hrs"
              value={settings.hoursPerLanding}
              min={0}
              onValueChange={(v) => updateSettings({ hoursPerLanding: v })}
            />
            <NumberField
              label="Hours / Weave"
              suffix="hrs"
              value={settings.hoursPerWeave}
              min={0}
              onValueChange={(v) => updateSettings({ hoursPerWeave: v })}
            />
          </div>
        </SettingsSubsection>
      </Card>
      ) : null}

      {tab === 'job-types' ? (
      <Card
        id="job-types"
        title="Job Types"
        description="Selectable on each estimate. Profiles below choose what auto-loads for each type."
        action={
          <Button
            variant="secondary"
            onClick={() => {
              const jobTypes = [...settings.jobTypes, 'New type']
              updateSettings({
                jobTypes,
                jobTypeProfiles: syncJobTypeProfiles(
                  jobTypes,
                  settings.jobTypeProfiles ?? [],
                ),
              })
            }}
          >
            + Add Type
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {settings.jobTypes.map((type, index) => (
            <div
              key={index}
              className="flex items-center gap-1 rounded-[4px] border border-cream/10 bg-dark/40 py-1 pl-2 pr-1"
            >
              <input
                value={type}
                onChange={(e) => {
                  const next = [...settings.jobTypes]
                  const oldName = next[index]
                  next[index] = e.target.value
                  const profiles = (settings.jobTypeProfiles ?? []).map((p) =>
                    p.jobType === oldName
                      ? { ...p, jobType: e.target.value }
                      : p,
                  )
                  updateSettings({
                    jobTypes: next,
                    jobTypeProfiles: syncJobTypeProfiles(next, profiles),
                  })
                }}
                className="w-28 bg-transparent px-1 py-0.5 text-sm text-cream outline-none"
              />
              <button
                onClick={() => {
                  const jobTypes = settings.jobTypes.filter((_, i) => i !== index)
                  const profiles = (settings.jobTypeProfiles ?? []).filter(
                    (p) => p.jobType !== type,
                  )
                  updateSettings({
                    jobTypes,
                    jobTypeProfiles: syncJobTypeProfiles(jobTypes, profiles),
                  })
                }}
                className="rounded px-1.5 py-0.5 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
              >
                ✕
              </button>
            </div>
          ))}
          {settings.jobTypes.length === 0 ? (
            <p className="py-2 text-sm text-cream/30">
              No job types. Add one to select it on an estimate.
            </p>
          ) : null}
        </div>
        <SettingsSubsection
          title="Auto-load Profiles"
          description="Worksheet categories and catalog materials that load when a job type is selected."
        >
          <JobTypeProfilesSection settings={settings} />
        </SettingsSubsection>
      </Card>
      ) : null}

      {tab === 'catalog' ? (
      <>
      <Card
        id="catalog-setup"
        title="Catalog Setup"
        description="Suppliers and material category groups used to organize the catalog."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <SettingsSubsection
            bordered={false}
            title="Suppliers"
            action={
              <Button
                variant="secondary"
                onClick={() =>
                  updateSettings({
                    suppliers: [...settings.suppliers, 'New supplier'],
                  })
                }
              >
                + Add
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {settings.suppliers.map((supplier, index) => (
                <div
                  key={index}
                  className="flex items-center gap-1 rounded-[4px] border border-cream/10 bg-dark/40 py-1 pl-2 pr-1"
                >
                  <input
                    value={supplier}
                    onChange={(e) => {
                      const next = [...settings.suppliers]
                      next[index] = e.target.value
                      updateSettings({ suppliers: next })
                    }}
                    className="w-36 bg-transparent px-1 py-0.5 text-sm text-cream outline-none"
                  />
                  <button
                    onClick={() =>
                      updateSettings({
                        suppliers: settings.suppliers.filter((_, i) => i !== index),
                      })
                    }
                    className="rounded px-1.5 py-0.5 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {settings.suppliers.length === 0 ? (
                <p className="py-2 text-sm text-cream/30">No suppliers yet.</p>
              ) : null}
            </div>
          </SettingsSubsection>

          <SettingsSubsection
            bordered={false}
            title="Material Categories"
            description={'“lumber” and “adhesive” drive special behavior — renaming them removes it.'}
            action={
              <Button
                variant="secondary"
                onClick={() =>
                  updateSettings({
                    materialCategories: [
                      ...settings.materialCategories,
                      'new category',
                    ],
                  })
                }
              >
                + Add
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {settings.materialCategories.map((category, index) => (
                <div
                  key={index}
                  className="flex items-center gap-1 rounded-[4px] border border-cream/10 bg-dark/40 py-1 pl-2 pr-1"
                >
                  <input
                    value={category}
                    onChange={(e) => {
                      const next = [...settings.materialCategories]
                      const oldValue = next[index]
                      const newValue = e.target.value
                      next[index] = newValue
                      const materialCatalog = settings.materialCatalog.map((m) =>
                        m.category === oldValue
                          ? { ...m, category: newValue }
                          : m,
                      )
                      updateSettings({ materialCategories: next, materialCatalog })
                    }}
                    className="w-32 bg-transparent px-1 py-0.5 text-sm capitalize text-cream outline-none"
                  />
                  <button
                    onClick={() =>
                      updateSettings({
                        materialCategories: settings.materialCategories.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                    className="rounded px-1.5 py-0.5 text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {settings.materialCategories.length === 0 ? (
                <p className="py-2 text-sm text-cream/30">No categories yet.</p>
              ) : null}
            </div>
          </SettingsSubsection>
        </div>
      </Card>

      <Card
        id="materials-catalog"
        title="Materials Catalog"
        description="Finishes, lumber, stair parts, and supplies. Quantities auto-calculate from job square footage."
      >
        <div className="mb-2 max-w-xs">
          <NumberField
            label="Default Waste %"
            suffix="%"
            value={settings.wasteFactor}
            min={0}
            onValueChange={(v) => updateSettings({ wasteFactor: v })}
          />
        </div>
        <MaterialCatalogCard
          embedded
          title="Finishes & Supplies"
          description="Coverage is usable sq ft per unit. Star favorites for quick add on estimates."
          materials={nonLumberMaterials}
          tableId="materials"
          columns={MATERIAL_COLUMNS}
          settings={settings}
          adhesives={adhesives}
          updateMaterialDef={updateMaterialDef}
          removeMaterialDef={removeMaterialDef}
          onAdd={() => addMaterialDef()}
          addLabel="+ Add Material"
          emptyLabel="materials"
        />
        <LumberCard
          embedded
          lumber={lumberMaterials}
          settings={settings}
          adhesives={adhesives}
          updateMaterialDef={updateMaterialDef}
          removeMaterialDef={removeMaterialDef}
          onAdd={() =>
            addMaterialDef({
              name: '',
              category: 'lumber',
              unit: 'sqft',
              coverageSqFt: 1,
              widthIn: 0,
              species: '',
              grade: '',
              lumberPart: 'flooring',
              supplier: CATALOG_SUPPLIER,
            })
          }
        />
        <StairPartsCard
          embedded
          stairParts={stairPartMaterials}
          updateMaterialDef={updateMaterialDef}
        />
      </Card>

      <CategoriesCard
        categories={settings.categories}
        columns={CATEGORY_COLUMNS}
        updateCategory={updateCategory}
        updateSettings={updateSettings}
        removeCategory={removeCategory}
        moveCategory={moveCategory}
        onAdd={addCategory}
      />
      </>
      ) : null}
    </div>
  )
}
