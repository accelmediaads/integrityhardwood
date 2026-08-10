import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { pdf } from '@react-pdf/renderer'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { computeTotals, formatMoney } from '../services/calc'
import { resolveBidLines, resolveBidTerms, bidDescriptionForAspect, bidLinesOutsideAspects } from '../services/bidLines'
import {
  hasFloorOptionCompare,
  resolveFloorOptionTotals,
} from '../services/floorOptions'
import {
  hasFinishOptionCompare,
  resolveBidFinishOptions,
} from '../services/finishOptions'
import { resolveAspectTotals, resolveScenarioTotals } from '../services/jobAspects'
import { downloadBlob, jobFileFromBlob } from '../services/jobFiles'
import { BidDocument } from '../pdf/BidDocument'
import { Button } from '../ui/Button'
import { FormattedRichText } from '../ui/FormattedRichText'
import { slugify } from '../utils/date'
import { useAuthStore } from '../store/useAuthStore'

function formatDate(iso: string): string {
  if (!iso) return '--'
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US')
}

export function BidPreview() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const estimate = useEstimatesStore((s) => s.estimates.find((e) => e.id === id))
  const addFile = useEstimatesStore((s) => s.addFile)
  const settings = useSettingsStore((s) => s.settings)
  const canOpenEstimate = useAuthStore((s) => s.canOpenEstimate)
  const [generating, setGenerating] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    if (estimate && !canOpenEstimate(estimate)) {
      navigate('/', { replace: true })
    }
  }, [estimate, canOpenEstimate, navigate])

  if (!estimate) {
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

  const { company, bidTerms } = settings
  const { customer, dates, job } = estimate
  const totals = computeTotals(estimate)
  const lines = resolveBidLines(estimate)
  const terms = resolveBidTerms(estimate, bidTerms)
  const compareReady = hasFloorOptionCompare(estimate)
  const floorOptionTotals = compareReady
    ? resolveFloorOptionTotals(estimate, settings)
    : []
  const finishCompareReady = hasFinishOptionCompare(estimate)
  const bidFinishOptions = finishCompareReady
    ? resolveBidFinishOptions(estimate, settings)
    : []
  const aspectPackages = resolveAspectTotals(estimate)
  const scenarios = resolveScenarioTotals(estimate)
  // Mixed Install+Refinish rooms use scenario prices; otherwise aspect packages.
  const showScenarioPricing =
    !compareReady && scenarios.showScenarioPricing
  const showAspectPricing =
    !compareReady &&
    aspectPackages.showAspectPricing &&
    !showScenarioPricing
  const extraBidLines = showAspectPricing
    ? bidLinesOutsideAspects(lines, aspectPackages.aspects, estimate)
    : lines

  const bidFileName = `bid-${slugify(customer.name)}-${dates.estimateDate || 'draft'}.pdf`

  const buildBidBlob = () =>
    pdf(
      <BidDocument
        estimate={estimate}
        company={company}
        bidTerms={bidTerms}
        settings={settings}
      />,
    ).toBlob()

  const downloadPdf = async () => {
    setGenerating(true)
    setStatusMsg('')
    try {
      const blob = await buildBidBlob()
      downloadBlob(blob, bidFileName)
      const file = await jobFileFromBlob(blob, {
        name: bidFileName,
        kind: 'bid',
        note: 'Generated bid PDF',
      })
      addFile(estimate.id, file)
      setStatusMsg('Saved to Files')
    } catch (e) {
      setStatusMsg(
        e instanceof Error ? e.message : 'Could not generate bid PDF',
      )
    } finally {
      setGenerating(false)
    }
  }

  const saveToFilesOnly = async () => {
    setGenerating(true)
    setStatusMsg('')
    try {
      const blob = await buildBidBlob()
      const file = await jobFileFromBlob(blob, {
        name: bidFileName,
        kind: 'bid',
        note: 'Generated bid PDF',
      })
      addFile(estimate.id, file)
      setStatusMsg('Saved to Files')
    } catch (e) {
      setStatusMsg(
        e instanceof Error ? e.message : 'Could not save bid PDF',
      )
    } finally {
      setGenerating(false)
    }
  }

  const cityLine = [customer.city, customer.state].filter(Boolean).join(', ')
  const companyCity = [company.city, company.state].filter(Boolean).join(', ')
  const displaySqFt =
    estimate.areas.length > 0 ? totals.areaSquareFeet : job.squareFeet

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => navigate(`/estimate/${estimate.id}`)}
        >
          ← Back to editor
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {statusMsg ? (
            <span className="text-xs text-cream/50">{statusMsg}</span>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimate.id}/acceptance/preview`)}
          >
            View acceptance
          </Button>
          <Button
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimate.id}/acceptance`)}
          >
            Edit acceptance
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            Print
          </Button>
          <Button
            variant="secondary"
            onClick={() => void saveToFilesOnly()}
            disabled={generating}
          >
            Save to Files
          </Button>
          <Button onClick={() => void downloadPdf()} disabled={generating}>
            {generating ? 'Generating…' : 'Download PDF'}
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-3xl bg-brand-cream p-10 text-brand-dark shadow-2xl shadow-black/40">
        <div className="flex items-start justify-between gap-6 border-b-2 border-gold pb-5">
          <div className="flex items-start gap-3">
            {company.logo ? (
              <img
                src={company.logo}
                alt="Logo"
                className="h-16 w-16 object-contain"
              />
            ) : null}
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-dark">
                {company.name || 'Your Company'}
              </h1>
              <div className="mt-1 text-xs leading-relaxed text-warm">
                {company.address ? <div>{company.address}</div> : null}
                {companyCity || company.zip ? (
                  <div>
                    {[companyCity, company.zip].filter(Boolean).join(' ')}
                  </div>
                ) : null}
                {company.phone ? <div>{company.phone}</div> : null}
                {company.email ? <div>{company.email}</div> : null}
                {company.license ? <div>Lic# {company.license}</div> : null}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-display text-3xl font-bold tracking-wide text-brand-dark">
              ESTIMATE
            </div>
            <div className="mt-1 text-xs text-warm">
              <div>Date: {formatDate(dates.estimateDate)}</div>
              {dates.startDate ? (
                <div>Start: {formatDate(dates.startDate)}</div>
              ) : null}
              {dates.completionDate ? (
                <div>Est. Completion: {formatDate(dates.completionDate)}</div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6">
          <div>
            <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Prepared For
            </div>
            <div className="font-semibold text-brand-dark">
              {customer.name || '--'}
            </div>
            {customer.address ? <div>{customer.address}</div> : null}
            {cityLine || customer.zip ? (
              <div>{[cityLine, customer.zip].filter(Boolean).join(' ')}</div>
            ) : null}
            {customer.phone ? <div>{customer.phone}</div> : null}
            {customer.email ? <div>{customer.email}</div> : null}
          </div>
          <div>
            <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Project
            </div>
            {job.jobType ? (
              <div className="font-semibold text-brand-dark">{job.jobType}</div>
            ) : null}
            {displaySqFt > 0 ? (
              <div>{displaySqFt.toLocaleString('en-US')} sq ft</div>
            ) : null}
            {compareReady ? (
              <div className="text-sm text-warm">Floor options below</div>
            ) : job.floorType ? (
              <div>{job.floorType}</div>
            ) : null}
            {job.description ? (
              <FormattedRichText
                text={job.description}
                className="mt-1 text-sm text-brand-dark"
              />
            ) : null}
            {job.notes ? (
              <FormattedRichText
                text={job.notes}
                className="mt-1 text-sm text-warm"
              />
            ) : null}
          </div>
        </div>

        {!showAspectPricing ? (
          <table className="mt-6 w-full text-sm">
            <thead>
              <tr className="bg-brand-dark text-left text-[0.65rem] uppercase tracking-[0.15em] text-brand-cream">
                <th className="px-3 py-2.5 font-medium">Description</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr
                  key={line.id}
                  className={index % 2 === 1 ? 'bg-warm/10' : ''}
                >
                  <td className="px-3 py-2">
                    <div className="font-medium text-brand-dark">{line.title}</div>
                    {line.description ? (
                      <FormattedRichText
                        text={line.description}
                        className="mt-0.5 text-sm text-warm"
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {compareReady ? (
          <table className="mt-6 w-full text-sm">
            <thead>
              <tr className="bg-brand-dark text-left text-[0.65rem] uppercase tracking-[0.15em] text-brand-cream">
                <th className="px-3 py-2.5 font-medium">Floor type</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {floorOptionTotals.map((opt, index) => (
                <tr
                  key={opt.id}
                  className={index % 2 === 1 ? 'bg-warm/10' : ''}
                >
                  <td className="px-3 py-2.5 font-medium text-brand-dark">
                    {opt.label}
                  </td>
                  <td className="px-3 py-2.5 text-right font-display text-lg font-bold text-brand-dark">
                    {formatMoney(opt.grandTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : showScenarioPricing ? (
          <div className="mt-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-brand-dark text-left text-[0.65rem] uppercase tracking-[0.15em] text-brand-cream">
                  <th className="px-3 py-2.5 font-medium">Option</th>
                  <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.scenarios.map((row, index) => (
                  <tr
                    key={row.id}
                    className={index % 2 === 1 ? 'bg-warm/10' : ''}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-brand-dark">{row.label}</div>
                      {row.includes.length > 0 ? (
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-warm">
                          {row.includes.map((item, i) => (
                            <li key={`${row.id}-${i}`}>{item}</li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right font-display text-lg font-bold text-brand-dark">
                      {formatMoney(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-warm">
              Shared sand &amp; finish work is sized from the rooms in each
              option — the combined price does not double-count it.
            </p>
          </div>
        ) : showAspectPricing ? (
          <div className="mt-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-brand-dark text-left text-[0.65rem] uppercase tracking-[0.15em] text-brand-cream">
                  <th className="px-3 py-2.5 font-medium">Description</th>
                  <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const pricedGroups = aspectPackages.groups
                  const showGroupHeaders = pricedGroups.some((g) => g.id != null)
                  let rowIndex = 0
                  const aspectRows = pricedGroups.flatMap((group) => {
                    const header =
                      showGroupHeaders && group.label
                        ? [
                            <tr key={`grp-${group.id ?? 'other'}`}>
                              <td
                                colSpan={2}
                                className="bg-brand-dark/90 px-3 py-2 text-[0.65rem] font-medium uppercase tracking-[0.15em] text-brand-cream"
                              >
                                {group.label}
                              </td>
                            </tr>,
                          ]
                        : []
                    const rows = group.aspects.map((aspect) => {
                      const index = rowIndex++
                      const desc = bidDescriptionForAspect(
                        aspect,
                        lines,
                        estimate,
                      )
                      return (
                        <tr
                          key={aspect.id}
                          className={index % 2 === 1 ? 'bg-warm/10' : ''}
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-brand-dark">
                              {aspect.label}
                              {aspect.squareFeet != null &&
                              aspect.squareFeet > 0 ? (
                                <span className="ml-2 text-sm font-normal text-warm">
                                  {aspect.squareFeet.toLocaleString('en-US')}{' '}
                                  sq ft
                                </span>
                              ) : null}
                              {aspect.optional ? (
                                <span className="ml-2 text-xs font-normal text-warm">
                                  {aspect.included
                                    ? 'Optional · in default'
                                    : 'Optional · add-on'}
                                </span>
                              ) : null}
                            </div>
                            {desc.richText ? (
                              <FormattedRichText
                                text={desc.richText}
                                className="mt-1 text-sm text-warm"
                              />
                            ) : desc.bullets.length > 0 ? (
                              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-warm">
                                {desc.bullets.map((item, i) => (
                                  <li key={`${aspect.id}-${i}`}>{item}</li>
                                ))}
                              </ul>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 text-right font-display text-lg font-bold text-brand-dark">
                            {formatMoney(aspect.amount)}
                          </td>
                        </tr>
                      )
                    })
                    return [...header, ...rows]
                  })
                  const extraRows = extraBidLines.map((line) => {
                    const index = rowIndex++
                    return (
                      <tr
                        key={line.id}
                        className={index % 2 === 1 ? 'bg-warm/10' : ''}
                      >
                        <td className="px-3 py-2.5" colSpan={2}>
                          <div className="font-medium text-brand-dark">
                            {line.title}
                          </div>
                          {line.description ? (
                            <FormattedRichText
                              text={line.description}
                              className="mt-0.5 text-sm text-warm"
                            />
                          ) : null}
                        </td>
                      </tr>
                    )
                  })
                  return [...aspectRows, ...extraRows]
                })()}
              </tbody>
            </table>
            <div className="mt-4 flex justify-end">
              <div className="w-72 text-sm">
                {aspectPackages.defaultPackageTotal !==
                aspectPackages.fullScopeTotal ? (
                  <div className="flex justify-between py-1 text-warm">
                    <span>Default package</span>
                    <span>
                      {formatMoney(aspectPackages.defaultPackageTotal)}
                    </span>
                  </div>
                ) : null}
                <div className="mt-2 flex justify-between border-t-2 border-gold pt-2 font-display text-xl font-bold text-brand-dark">
                  <span>TOTAL (full scope)</span>
                  <span>{formatMoney(aspectPackages.fullScopeTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex justify-end">
            <div className="w-64 text-sm">
              <div className="flex justify-between py-1">
                <span>Subtotal</span>
                <span>{formatMoney(totals.subtotal)}</span>
              </div>
              {totals.minimumAdjustment > 0 ? (
                <div className="flex justify-between py-1">
                  <span>Minimum Charge Adj.</span>
                  <span>{formatMoney(totals.minimumAdjustment)}</span>
                </div>
              ) : null}
              <div className="mt-2 flex justify-between border-t-2 border-gold pt-2 font-display text-xl font-bold text-brand-dark">
                <span>TOTAL</span>
                <span>{formatMoney(totals.grandTotal)}</span>
              </div>
            </div>
          </div>
        )}

        {finishCompareReady && bidFinishOptions.length > 0 ? (
          <table className="mt-6 w-full text-sm">
            <thead>
              <tr className="bg-brand-dark text-left text-[0.65rem] uppercase tracking-[0.15em] text-brand-cream">
                <th className="px-3 py-2.5 font-medium">Finish option</th>
                <th className="px-3 py-2.5 text-right font-medium">
                  Added price
                </th>
              </tr>
            </thead>
            <tbody>
              {bidFinishOptions.map((opt, index) => (
                <tr
                  key={opt.materialId}
                  className={index % 2 === 1 ? 'bg-warm/10' : ''}
                >
                  <td className="px-3 py-2.5 font-medium text-brand-dark">
                    {opt.name}
                  </td>
                  <td className="px-3 py-2.5 text-right font-display text-lg font-bold text-brand-dark">
                    {formatMoney(opt.addedPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {terms ? (
          <div className="mt-8 border-t border-warm/30 pt-3">
            <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Terms
            </div>
            <FormattedRichText
              text={terms}
              className="text-xs leading-relaxed text-warm"
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
