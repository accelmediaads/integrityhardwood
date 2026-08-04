import type { Estimate, MaterialLine } from '../types/estimate'
import type { Settings } from '../types/settings'
import { computeTotals, formatMoney } from './calc'
import {
  resolveMaterialLineCost,
  resolveMaterialLineQuantity,
} from './materialPools'

export interface PullSheetLine {
  id: string
  name: string
  category: string
  supplier: string
  unit: string
  quantity: number
  unitPrice: number
  lineCost: number
}

export interface PullSheetGroup {
  supplier: string
  lines: PullSheetLine[]
  subtotal: number
}

export interface MaterialsPullSheet {
  groups: PullSheetGroup[]
  grandTotal: number
  jobSquareFeet: number
  installSquareFeet: number
  wasteFactor: number
}

function toPullLine(
  line: MaterialLine,
  estimate: Estimate,
  jobSquareFeet: number,
  installSquareFeet: number,
  patchSquareFeet: number,
  settings?: Settings,
): PullSheetLine {
  const quantity = resolveMaterialLineQuantity(
    line,
    estimate.areas,
    estimate.job.jobType,
    jobSquareFeet,
    installSquareFeet,
    patchSquareFeet,
    estimate.wasteFactor,
    settings,
  )
  const lineCost = resolveMaterialLineCost(
    line,
    estimate.areas,
    estimate.job.jobType,
    jobSquareFeet,
    installSquareFeet,
    patchSquareFeet,
    estimate.wasteFactor,
    settings,
  )
  return {
    id: line.id,
    name: line.name,
    category: line.category,
    supplier: line.supplier.trim() || 'Unspecified',
    unit: line.unit,
    quantity,
    unitPrice: line.unitPrice,
    lineCost,
  }
}

/** Group estimate materials by supplier for a printable buy / PO list. */
export function buildMaterialsPullSheet(
  estimate: Estimate,
  settings?: Settings,
): MaterialsPullSheet {
  const totals = computeTotals(estimate, settings)
  const lines = estimate.materials.map((line) =>
    toPullLine(
      line,
      estimate,
      totals.jobSquareFeet,
      totals.installSquareFeet,
      totals.patchSquareFeet,
      settings,
    ),
  )

  const bySupplier = new Map<string, PullSheetLine[]>()
  for (const line of lines) {
    const list = bySupplier.get(line.supplier) ?? []
    list.push(line)
    bySupplier.set(line.supplier, list)
  }

  const groups: PullSheetGroup[] = [...bySupplier.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([supplier, groupLines]) => ({
      supplier,
      lines: groupLines.sort((a, b) => a.name.localeCompare(b.name)),
      subtotal: groupLines.reduce((sum, l) => sum + l.lineCost, 0),
    }))

  return {
    groups,
    grandTotal: groups.reduce((sum, g) => sum + g.subtotal, 0),
    jobSquareFeet: totals.jobSquareFeet,
    installSquareFeet: totals.installSquareFeet,
    wasteFactor: estimate.wasteFactor,
  }
}

export { formatMoney }

export function formatPullQty(qty: number, unit: string): string {
  const rounded = Number.isInteger(qty) ? String(qty) : qty.toFixed(2)
  return unit ? `${rounded} ${unit}` : rounded
}

export function materialsPullSheetToCsv(sheet: MaterialsPullSheet): string {
  const rows: string[] = [
    ['Supplier', 'Material', 'Category', 'Qty', 'Unit', 'Unit Price', 'Line Cost']
      .map(csvEscape)
      .join(','),
  ]
  for (const group of sheet.groups) {
    for (const line of group.lines) {
      rows.push(
        [
          group.supplier,
          line.name,
          line.category,
          String(line.quantity),
          line.unit,
          line.unitPrice.toFixed(2),
          line.lineCost.toFixed(2),
        ]
          .map(csvEscape)
          .join(','),
      )
    }
  }
  rows.push(
    ['', '', '', '', '', 'Grand Total', sheet.grandTotal.toFixed(2)]
      .map(csvEscape)
      .join(','),
  )
  return rows.join('\n')
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}
