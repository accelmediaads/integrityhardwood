import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { pdf } from '@react-pdf/renderer'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import {
  ACCEPTANCE_CLAUSE_SECTIONS,
  acceptanceScopeSummary,
  buildAcceptanceDraft,
  companyPartyText,
  customerPartyText,
  formatAcceptanceMoney,
  isClauseOmitted,
} from '../services/acceptanceForm'
import { computeTotals } from '../services/calc'
import { downloadBlob, jobFileFromBlob } from '../services/jobFiles'
import { AcceptanceDocument } from '../pdf/AcceptanceDocument'
import { Button } from '../ui/Button'
import { FormattedRichText } from '../ui/FormattedRichText'
import { formatDate, slugify } from '../utils/date'

function Clause({
  label,
  children,
}: {
  label: string
  children: string
}) {
  return (
    <section className="mb-4">
      <h2 className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
        {label}
      </h2>
      <FormattedRichText text={children} className="text-sm leading-relaxed text-brand-dark" />
    </section>
  )
}

export function AcceptancePreview() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const estimate = useEstimatesStore((s) => s.estimates.find((e) => e.id === id))
  const addFile = useEstimatesStore((s) => s.addFile)
  const settings = useSettingsStore((s) => s.settings)
  const [generating, setGenerating] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')

  const form = useMemo(
    () =>
      estimate
        ? buildAcceptanceDraft(estimate, settings, estimate.acceptance ?? null)
        : null,
    [estimate, settings],
  )

  if (!estimate || !form) {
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

  const totals = computeTotals(estimate)
  const scope = acceptanceScopeSummary(estimate)
  const company = settings.company
  const scopeIntro = `${scope.jobType} ${scope.squareFeet.toLocaleString('en-US')} sq ft hardwood floors at ${scope.address}.`
  const includes = (form.scopeIncludes ?? '').trim()
  const scopeBody = includes
    ? `${scopeIntro}\nIncludes:\n${includes}`
    : `${scopeIntro} Includes as described in the bid.`
  const priceParts = [
    formatAcceptanceMoney(totals.grandTotal),
    `Deposit ${formatAcceptanceMoney(form.depositAmount)}.`,
    (form.progressPayments ?? '').trim(),
  ].filter(Boolean)
  const clauses = ACCEPTANCE_CLAUSE_SECTIONS.filter(
    ({ key }) => !isClauseOmitted(form, key),
  )
  const fileName = `acceptance-${slugify(estimate.customer.name || estimate.id)}.pdf`
  const accepted = Boolean(form.completedAt)
  const awaitingCustomer = Boolean(form.sentForSignatureAt) && !accepted

  const buildPdfBlob = () =>
    pdf(
      <AcceptanceDocument
        estimate={estimate}
        settings={settings}
        form={form}
      />,
    ).toBlob()

  const downloadPdf = async () => {
    setGenerating(true)
    setStatusMsg('')
    try {
      const blob = await buildPdfBlob()
      downloadBlob(blob, fileName)
      setStatusMsg('PDF downloaded')
    } catch (e) {
      setStatusMsg(
        e instanceof Error ? e.message : 'Could not download acceptance PDF',
      )
    } finally {
      setGenerating(false)
    }
  }

  const saveToFiles = async () => {
    setGenerating(true)
    setStatusMsg('')
    try {
      const blob = await buildPdfBlob()
      const file = await jobFileFromBlob(blob, {
        name: fileName,
        kind: 'acceptance',
        note: accepted
          ? 'Acceptance PDF'
          : 'Acceptance preview PDF',
      })
      addFile(estimate.id, file)
      setStatusMsg('Saved to Files')
    } catch (e) {
      setStatusMsg(
        e instanceof Error ? e.message : 'Could not save acceptance PDF',
      )
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => navigate(`/estimate/${estimate.id}`)}
          >
            ← Estimate
          </Button>
          <div>
            <h1 className="font-display text-xl font-bold text-cream sm:text-2xl">
              Acceptance preview
            </h1>
            {awaitingCustomer ? (
              <p className="mt-0.5 text-xs text-gold/80">
                Sent for customer signature
              </p>
            ) : accepted ? (
              <p className="mt-0.5 text-xs text-emerald-400/80">Accepted</p>
            ) : (
              <p className="mt-0.5 text-xs text-cream/45">
                Customer-facing document view
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusMsg ? (
            <span className="text-xs text-cream/50">{statusMsg}</span>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimate.id}/acceptance`)}
          >
            Edit form
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            Print
          </Button>
          <Button
            variant="secondary"
            onClick={() => void saveToFiles()}
            disabled={generating}
          >
            Save to Files
          </Button>
          <Button onClick={() => void downloadPdf()} disabled={generating}>
            {generating ? 'Working…' : 'Download PDF'}
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-3xl bg-brand-cream p-10 text-brand-dark shadow-2xl shadow-black/40">
        <h1 className="font-display text-2xl font-bold text-brand-dark">
          Hardwood Flooring Acceptance
        </h1>
        <p className="mt-1 text-xs text-warm">
          {company.name || 'Contractor'} · Job agreement requiring signatures
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Business
            </div>
            <pre className="whitespace-pre-wrap rounded border border-warm/30 bg-white/60 px-3 py-2 text-sm leading-relaxed text-brand-dark">
              {companyPartyText(company)}
            </pre>
          </div>
          <div>
            <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Customer
            </div>
            <pre className="whitespace-pre-wrap rounded border border-warm/30 bg-white/60 px-3 py-2 text-sm leading-relaxed text-brand-dark">
              {customerPartyText(estimate)}
            </pre>
          </div>
        </div>

        <div className="mt-6 border-t border-warm/25 pt-5">
          <Clause label="Scope">{scopeBody}</Clause>
          <Clause label="Timeline">
            {`Start ${estimate.dates.startDate ? formatDate(estimate.dates.startDate) : '[date]'}, complete ${estimate.dates.completionDate ? formatDate(estimate.dates.completionDate) : '[date]'}.`}
          </Clause>
          <Clause label="Price">{priceParts.join('\n')}</Clause>
          <Clause label="Payment Terms">
            {`Due within ${form.paymentDueDays} days. Late fee ${form.lateFeePercent}%.`}
          </Clause>
          {clauses.map(({ key, title }) => (
            <Clause key={key} label={title}>
              {form[key]}
            </Clause>
          ))}
        </div>

        <div className="mt-8 grid gap-8 border-t border-warm/25 pt-6 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Business signature
            </div>
            {form.businessSignatureDataUrl ? (
              <img
                src={form.businessSignatureDataUrl}
                alt="Business signature"
                className="mb-2 h-14 max-w-[200px] object-contain"
              />
            ) : (
              <div className="mb-2 border-b border-brand-dark pt-10" />
            )}
            <p className="text-xs text-warm">
              {form.businessSignerName || '—'} · Date:{' '}
              {form.businessSignedAt ? formatDate(form.businessSignedAt) : '_____'}
            </p>
          </div>
          <div>
            <div className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold">
              Customer signature
            </div>
            {form.customerSignatureDataUrl ? (
              <img
                src={form.customerSignatureDataUrl}
                alt="Customer signature"
                className="mb-2 h-14 max-w-[200px] object-contain"
              />
            ) : (
              <div className="mb-2 border-b border-brand-dark pt-10" />
            )}
            <p className="text-xs text-warm">
              {form.customerSignatureDataUrl || form.customerReturnedOffline
                ? `${form.customerSignerName || '—'} · Date: ${
                    form.customerSignedAt
                      ? formatDate(form.customerSignedAt)
                      : '_____'
                  }`
                : 'Please sign and return (email or physical copy)'}
            </p>
            {form.customerReturnedOffline && !form.customerSignatureDataUrl ? (
              <p className="mt-1 text-xs text-warm">
                Signed copy returned
                {form.customerSignedAt
                  ? ` · ${formatDate(form.customerSignedAt)}`
                  : ''}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
