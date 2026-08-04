import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import {
  downloadCatalogCsv,
  downloadEstimatesCsv,
  formatMoney,
} from '../services/csvExport'
import {
  buildJobTypeRows,
  buildLaborMaterialsSplit,
  buildPeriodComparison,
  buildPipeline,
} from '../services/reportAnalytics'
import {
  buildPeriodMonthlyRows,
  customRange,
  currentFiscalQuarter,
  filterEstimatesByRange,
  fiscalQuarterRange,
  monthRange,
  priorReportRange,
  shiftFiscalQuarter,
  shiftMonthKey,
  summarizeEstimates,
  yearRange,
  type ReportPeriodMode,
} from '../services/reportPeriod'
import { todayIso } from '../utils/date'
import { Button } from '../ui/Button'
import { TextField } from '../ui/inputs'

function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

const MODE_LABELS: Record<ReportPeriodMode, string> = {
  custom: 'Custom',
  month: 'Month',
  year: 'Year',
  fiscalQuarter: 'Fiscal Q',
  all: 'All',
}

export function ReportsScreen() {
  const navigate = useNavigate()
  const estimates = useEstimatesStore((s) => s.estimates)
  const catalog = useSettingsStore((s) => s.settings.materialCatalog)

  const [mode, setMode] = useState<ReportPeriodMode>('month')
  const [monthKey, setMonthKey] = useState(() => todayIso().slice(0, 7))
  const [yearKey, setYearKey] = useState(() => todayIso().slice(0, 4))
  const [fq, setFq] = useState(() => currentFiscalQuarter())
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date()
    d.setDate(1)
    return todayIso(d)
  })
  const [customTo, setCustomTo] = useState(() => todayIso())

  const range = useMemo(() => {
    if (mode === 'all') return null
    if (mode === 'month') return monthRange(monthKey)
    if (mode === 'year') return yearRange(yearKey)
    if (mode === 'fiscalQuarter') {
      return fiscalQuarterRange(fq.year, fq.quarter)
    }
    if (!customFrom || !customTo) return null
    return customRange(customFrom, customTo)
  }, [mode, monthKey, yearKey, fq, customFrom, customTo])

  const priorRange = useMemo(
    () => priorReportRange(mode, range, { monthKey, yearKey, fq }),
    [mode, range, monthKey, yearKey, fq],
  )

  const filtered = useMemo(
    () => filterEstimatesByRange(estimates, range),
    [estimates, range],
  )

  const summary = useMemo(() => {
    const key =
      mode === 'all'
        ? 'all'
        : mode === 'month'
          ? monthKey
          : mode === 'year'
            ? yearKey
            : mode === 'fiscalQuarter'
              ? `${fq.year}-Q${fq.quarter}`
              : `${customFrom}_${customTo}`
    return summarizeEstimates(filtered, key, range?.label ?? 'All time')
  }, [filtered, mode, monthKey, yearKey, fq, customFrom, customTo, range])

  const rows = useMemo(() => buildPeriodMonthlyRows(filtered), [filtered])
  const jobTypes = useMemo(() => buildJobTypeRows(filtered), [filtered])
  const laborMats = useMemo(
    () => buildLaborMaterialsSplit(filtered),
    [filtered],
  )
  const pipeline = useMemo(() => buildPipeline(estimates), [estimates])
  const comparison = useMemo(
    () =>
      buildPeriodComparison(
        estimates,
        range,
        priorRange,
        range?.label ?? 'This period',
      ),
    [estimates, range, priorRange],
  )

  const openPipeline = pipeline.filter(
    (b) =>
      b.status === 'draft' ||
      b.status === 'sent' ||
      b.status === 'awaiting_signature' ||
      b.status === 'deferred',
  )
  const openValue = openPipeline.reduce((sum, b) => sum + b.value, 0)
  const openCount = openPipeline.reduce((sum, b) => sum + b.count, 0)

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="tag">Numbers that matter</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-cream">
            Reports
          </h1>
          <p className="mt-1 text-sm text-cream/50">
            Wins, pipeline, and job mix for the selected period
          </p>
        </div>
        <Button variant="ghost" onClick={() => navigate('/')}>
          ← Estimates
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            'custom',
            'month',
            'year',
            'fiscalQuarter',
            'all',
          ] as ReportPeriodMode[]
        ).map((m) => (
          <Button
            key={m}
            variant={mode === m ? 'primary' : 'secondary'}
            onClick={() => setMode(m)}
          >
            {MODE_LABELS[m]}
          </Button>
        ))}
      </div>

      {mode === 'month' ? (
        <PeriodNav
          label={monthRange(monthKey).label}
          onPrev={() => setMonthKey((k) => shiftMonthKey(k, -1))}
          onNext={() => setMonthKey((k) => shiftMonthKey(k, 1))}
        />
      ) : null}

      {mode === 'year' ? (
        <PeriodNav
          label={yearKey}
          onPrev={() => setYearKey((k) => String(Number(k) - 1))}
          onNext={() => setYearKey((k) => String(Number(k) + 1))}
        />
      ) : null}

      {mode === 'fiscalQuarter' ? (
        <PeriodNav
          label={fiscalQuarterRange(fq.year, fq.quarter).label}
          onPrev={() =>
            setFq((cur) => shiftFiscalQuarter(cur.year, cur.quarter, -1))
          }
          onNext={() =>
            setFq((cur) => shiftFiscalQuarter(cur.year, cur.quarter, 1))
          }
        />
      ) : null}

      {mode === 'custom' ? (
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <TextField
            label="From"
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
          />
          <TextField
            label="To"
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
          />
        </div>
      ) : null}

      <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Period" value={summary.label} subtle />
        <StatCard
          label="Accepted revenue"
          value={formatMoney(summary.acceptedRevenue)}
          hint={
            comparison
              ? `vs prior ${comparison.revenueDelta >= 0 ? '+' : ''}${formatMoney(comparison.revenueDelta)}`
              : undefined
          }
        />
        <StatCard
          label="Win rate"
          value={
            summary.accepted + summary.declined > 0
              ? pct(summary.winRate)
              : '—'
          }
        />
        <StatCard
          label="Hours sold"
          value={summary.acceptedHours.toLocaleString('en-US', {
            maximumFractionDigits: 1,
          })}
        />
      </section>

      <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Open pipeline"
          value={formatMoney(openValue)}
          hint={`${openCount} estimate${openCount === 1 ? '' : 's'}`}
        />
        <StatCard
          label="Labor (accepted)"
          value={formatMoney(laborMats.laborTotal)}
        />
        <StatCard
          label="Materials (accepted)"
          value={formatMoney(laborMats.materialsTotal)}
        />
        <StatCard
          label="$ / hour"
          value={
            laborMats.laborHours > 0
              ? formatMoney(laborMats.effectivePerHour)
              : '—'
          }
        />
      </section>

      <SimpleTable
        title="By job type"
        empty="No bids in this period."
        columns={['Job type', 'Bids', 'Won', 'Win rate', 'Revenue']}
        rows={jobTypes.map((r) => [
          r.jobType,
          String(r.bids),
          String(r.accepted),
          r.accepted + r.declined > 0 ? pct(r.winRate) : '—',
          formatMoney(r.revenue),
        ])}
      />

      <SimpleTable
        title={mode === 'month' ? 'Period detail' : 'Monthly breakdown'}
        empty="No estimates in this period."
        columns={['Month', 'Bids', 'Accepted', 'Win rate', 'Revenue', 'Hours']}
        rows={rows.map((row) => [
          row.label,
          String(row.totalEstimates),
          String(row.accepted),
          row.accepted + row.declined > 0 ? pct(row.winRate) : '—',
          formatMoney(row.acceptedRevenue),
          row.acceptedHours.toLocaleString('en-US', {
            maximumFractionDigits: 1,
          }),
        ])}
      />

      <section className="rounded-[4px] border border-cream/10 bg-deep p-5">
        <h2 className="mb-3 font-display text-lg font-bold text-cream">
          Export
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={filtered.length === 0}
            onClick={() => downloadEstimatesCsv(filtered)}
          >
            Estimates CSV ({filtered.length})
          </Button>
          <Button
            variant="secondary"
            disabled={catalog.length === 0}
            onClick={() => downloadCatalogCsv(catalog)}
          >
            Catalog CSV
          </Button>
        </div>
      </section>
    </div>
  )
}

function PeriodNav({
  label,
  onPrev,
  onNext,
}: {
  label: string
  onPrev: () => void
  onNext: () => void
}) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <Button variant="ghost" onClick={onPrev}>
        ← Prev
      </Button>
      <span className="font-display text-lg text-cream">{label}</span>
      <Button variant="ghost" onClick={onNext}>
        Next →
      </Button>
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  subtle,
}: {
  label: string
  value: string
  hint?: string
  subtle?: boolean
}) {
  return (
    <div className="rounded-[4px] border border-cream/10 bg-deep p-4">
      <p className="text-[0.65rem] uppercase tracking-[0.18em] text-gold">
        {label}
      </p>
      <p
        className={`mt-2 font-display font-bold text-cream ${
          subtle ? 'text-lg' : 'text-2xl'
        }`}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-cream/45">{hint}</p> : null}
    </div>
  )
}

function SimpleTable({
  title,
  empty,
  columns,
  rows,
}: {
  title: string
  empty: string
  columns: string[]
  rows: string[][]
}) {
  return (
    <section className="mb-8 overflow-hidden rounded-[4px] border border-cream/10 bg-deep">
      <div className="border-b border-cream/10 px-5 py-4">
        <h2 className="font-display text-lg font-bold text-cream">{title}</h2>
      </div>
      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-cream/50">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-cream/10 text-[0.65rem] uppercase tracking-[0.18em] text-gold">
              <tr>
                {columns.map((c, i) => (
                  <th
                    key={c}
                    className={`px-5 py-3 font-medium ${i > 0 ? 'text-right' : ''}`}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/5">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-cream/5">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={
                        ci === 0
                          ? 'px-5 py-3 font-medium text-cream'
                          : ci === row.length - 1 || columns[ci] === 'Revenue'
                            ? 'px-5 py-3 text-right font-semibold text-gold'
                            : 'px-5 py-3 text-right text-cream/70'
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
