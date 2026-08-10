import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import {
  buildMaterialsPullSheet,
  formatMoney,
  formatPullQty,
  materialsPullSheetToCsv,
} from '../services/materialsPull'
import { jobFileFromBlob } from '../services/jobFiles'
import { formatDate, slugify } from '../utils/date'
import { Button } from '../ui/Button'
import { useAuthStore } from '../store/useAuthStore'

export function MaterialsPullScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const estimate = useEstimatesStore((s) => s.estimates.find((e) => e.id === id))
  const addFile = useEstimatesStore((s) => s.addFile)
  const company = useSettingsStore((s) => s.settings.company)
  const settings = useSettingsStore((s) => s.settings)
  const canOpenEstimate = useAuthStore((s) => s.canOpenEstimate)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    if (estimate && !canOpenEstimate(estimate)) {
      navigate('/', { replace: true })
    }
  }, [estimate, canOpenEstimate, navigate])

  const sheet = useMemo(
    () => (estimate ? buildMaterialsPullSheet(estimate, settings) : null),
    [estimate, settings],
  )

  if (!estimate || !sheet) {
    return (
      <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep p-12 text-center">
        <p className="font-display text-lg font-semibold text-cream">
          Estimate not found
        </p>
        <div className="mt-4 flex justify-center">
          <Button onClick={() => navigate('/')}>Back to estimates</Button>
        </div>
      </div>
    )
  }

  const saveToFiles = async () => {
    setSaving(true)
    setStatusMsg('')
    try {
      const csv = materialsPullSheetToCsv(sheet)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const name = `materials-${slugify(estimate.customer.name || estimate.id)}.csv`
      const file = await jobFileFromBlob(blob, {
        name,
        kind: 'other',
        mimeType: 'text/csv',
        note: 'Generated materials pull sheet',
      })
      addFile(estimate.id, file)
      setStatusMsg('Saved to Files')
    } catch (e) {
      setStatusMsg(
        e instanceof Error ? e.message : 'Could not save materials list',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => navigate(`/estimate/${estimate.id}`)}
          >
            ← Estimate
          </Button>
          <h1 className="font-display text-2xl font-bold text-cream">
            Materials pull sheet
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusMsg ? (
            <span className="text-xs text-cream/50">{statusMsg}</span>
          ) : null}
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => void saveToFiles()}
          >
            {saving ? 'Saving…' : 'Save to Files'}
          </Button>
          <Button onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <div className="rounded-[4px] border border-cream/10 bg-deep p-6 print:border-0 print:bg-white print:p-0 print:text-black">
        <div className="mb-6 border-b border-cream/10 pb-4 print:border-stone-300">
          <p className="tag print:text-stone-600">{company.name || 'Integrity Hardwood'}</p>
          <h2 className="mt-1 font-display text-xl font-bold text-cream print:text-stone-900">
            {estimate.customer.name || 'Untitled estimate'}
          </h2>
          <p className="mt-1 text-sm text-cream/50 print:text-stone-600">
            {estimate.job.jobType || 'Job'}
            {estimate.dates.startDate
              ? ` · Start ${formatDate(estimate.dates.startDate)}`
              : ''}
            {` · ${sheet.jobSquareFeet.toLocaleString('en-US')} sq ft`}
            {sheet.wasteFactor > 0 ? ` · ${sheet.wasteFactor}% waste` : ''}
          </p>
          {estimate.customer.address ? (
            <p className="mt-1 text-sm text-cream/40 print:text-stone-500">
              {[
                estimate.customer.address,
                estimate.customer.city,
                estimate.customer.state,
                estimate.customer.zip,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          ) : null}
        </div>

        {sheet.groups.length === 0 ? (
          <p className="text-sm text-cream/50 print:text-stone-600">
            No materials on this estimate yet.
          </p>
        ) : (
          <div className="space-y-8">
            {sheet.groups.map((group) => (
              <section key={group.supplier}>
                <h3 className="mb-3 font-display text-lg font-semibold text-gold print:text-stone-800">
                  {group.supplier}
                </h3>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-cream/10 text-[0.65rem] uppercase tracking-[0.18em] text-gold print:border-stone-300 print:text-stone-600">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Item</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 text-right font-medium">Qty</th>
                      <th className="py-2 pr-3 text-right font-medium">Unit $</th>
                      <th className="py-2 text-right font-medium">Line</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream/5 print:divide-stone-200">
                    {group.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="py-2.5 pr-3 text-cream print:text-stone-900">
                          {line.name}
                        </td>
                        <td className="py-2.5 pr-3 capitalize text-cream/50 print:text-stone-600">
                          {line.category}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-cream print:text-stone-900">
                          {formatPullQty(line.quantity, line.unit)}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-cream/60 print:text-stone-600">
                          {formatMoney(line.unitPrice)}
                        </td>
                        <td className="py-2.5 text-right font-medium text-cream print:text-stone-900">
                          {formatMoney(line.lineCost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-cream/15 print:border-stone-300">
                      <td
                        colSpan={4}
                        className="py-2 text-right text-xs uppercase tracking-[0.15em] text-cream/50 print:text-stone-600"
                      >
                        Supplier subtotal
                      </td>
                      <td className="py-2 text-right font-semibold text-gold print:text-stone-900">
                        {formatMoney(group.subtotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </section>
            ))}

            <div className="flex justify-end border-t border-cream/15 pt-4 print:border-stone-300">
              <div className="text-right">
                <p className="text-[0.65rem] uppercase tracking-[0.18em] text-gold print:text-stone-600">
                  Materials total
                </p>
                <p className="font-display text-2xl font-bold text-cream print:text-stone-900">
                  {formatMoney(sheet.grandTotal)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
