import { useMemo } from 'react'
import type { MaterialDef } from '../../types/settings'
import {
  isFlooringLumber,
  lumberDisplayLabel,
  normalizeLumberMaterial,
} from '../../services/lumber'

const pickerSelect =
  'rounded-[4px] border border-cream/15 bg-dark/50 px-2 py-1.5 text-xs text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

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

function selectionFromMaterialId(
  lumber: MaterialDef[],
  materialId: string,
): { species: string; grade: string; width: string } {
  const def = lumber.find((m) => m.id === materialId)
  if (!def) return { species: '', grade: '', width: '' }
  return {
    species: def.species ?? '',
    grade: def.grade ?? '',
    width: String(def.widthIn),
  }
}

interface LumberPickerProps {
  catalog: MaterialDef[]
  value: string
  onChange: (materialId: string) => void
  /** Shown when no lumber is selected. */
  emptyLabel?: string
  compact?: boolean
}

export function LumberPicker({
  catalog,
  value,
  onChange,
  emptyLabel = 'Lumber…',
  compact = false,
}: LumberPickerProps) {
  const lumberCatalog = useMemo(
    () =>
      catalog
        .filter((m) => m.category === 'lumber' && isFlooringLumber(m))
        .map((m) => normalizeLumberMaterial(m)),
    [catalog],
  )

  const selected = selectionFromMaterialId(lumberCatalog, value)
  const species = selected.species
  const grade = selected.grade
  const width = selected.width

  const speciesOptions = speciesList(lumberCatalog)
  const gradeOptions = species ? gradesForSpecies(lumberCatalog, species) : []
  const widthOptions = species
    ? widthsForGrade(lumberCatalog, species, grade)
    : []

  const onSpeciesChange = (nextSpecies: string) => {
    if (!nextSpecies) {
      onChange('')
      return
    }
    const grades = gradesForSpecies(lumberCatalog, nextSpecies)
    const g = grades[0] ?? ''
    const widths = widthsForGrade(lumberCatalog, nextSpecies, g)
    const w = widths[0]
    const def = w
      ? lumberCatalog.find(
          (m) =>
            (m.species ?? '') === nextSpecies &&
            (m.grade ?? '') === g &&
            m.widthIn === w,
        )
      : undefined
    onChange(def?.id ?? '')
  }

  const onGradeChange = (nextGrade: string) => {
    if (!species) return
    const widths = widthsForGrade(lumberCatalog, species, nextGrade)
    const w = widths[0]
    const def = w
      ? lumberCatalog.find(
          (m) =>
            (m.species ?? '') === species &&
            (m.grade ?? '') === nextGrade &&
            m.widthIn === w,
        )
      : undefined
    onChange(def?.id ?? '')
  }

  const onWidthChange = (nextWidth: string) => {
    if (!species || !nextWidth) return
    const def = lumberCatalog.find(
      (m) =>
        (m.species ?? '') === species &&
        (m.grade ?? '') === grade &&
        m.widthIn === Number(nextWidth),
    )
    onChange(def?.id ?? '')
  }

  const wrapClass = compact
    ? 'flex flex-wrap items-center gap-1.5'
    : 'flex flex-wrap items-center gap-2'

  return (
    <div className={wrapClass}>
      <select
        value={species}
        onChange={(e) => onSpeciesChange(e.target.value)}
        className={pickerSelect}
        title="Species"
      >
        <option value="">{emptyLabel}</option>
        {speciesOptions.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {species ? (
        <select
          value={grade}
          onChange={(e) => onGradeChange(e.target.value)}
          disabled={gradeOptions.length <= 1}
          className={`${pickerSelect} disabled:opacity-40`}
          title="Grade"
        >
          {gradeOptions.map((g) => (
            <option key={g || '__std'} value={g}>
              {gradeLabel(g)}
            </option>
          ))}
        </select>
      ) : null}
      {species ? (
        <select
          value={width}
          onChange={(e) => onWidthChange(e.target.value)}
          className={pickerSelect}
          title="Width"
        >
          <option value="">Width…</option>
          {widthOptions.map((w) => (
            <option key={w} value={String(w)}>
              {w}"
            </option>
          ))}
        </select>
      ) : null}
      {value && species && width ? (
        <span className="text-[0.65rem] text-cream/45" title="Selected lumber">
          {lumberDisplayLabel(species, grade, Number(width))}
        </span>
      ) : null}
    </div>
  )
}
