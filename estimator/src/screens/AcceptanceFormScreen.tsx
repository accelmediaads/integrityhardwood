import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { pdf } from '@react-pdf/renderer'
import { useEstimatesStore } from '../store/useEstimatesStore'
import { useSettingsStore } from '../store/useSettingsStore'
import {
  ACCEPTANCE_CLAUSE_SECTIONS,
  acceptanceScopeSummary,
  businessSigned,
  buildAcceptanceDraft,
  companyPartyText,
  customerAcknowledged,
  customerPartyText,
  formatAcceptanceMoney,
  isClauseOmitted,
  omitAcceptanceClause,
  readyToAccept,
  restoreAcceptanceClause,
  type AcceptanceFormData,
} from '../services/acceptanceForm'
import { computeTotals } from '../services/calc'
import { downloadBlob, jobFileFromBlob } from '../services/jobFiles'
import { AcceptanceDocument } from '../pdf/AcceptanceDocument'
import { SignaturePad } from '../features/acceptance/SignaturePad'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { BulletTextArea } from '../ui/BulletTextArea'
import { Label, NumberField, TextField } from '../ui/inputs'
import { formatDate, slugify, todayIso } from '../utils/date'
import {
  canMarkBidAccepted,
  requiresLumberChoice,
} from '../services/floorOptions'
import { useAuthStore } from '../store/useAuthStore'

export function AcceptanceFormScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const estimate = useEstimatesStore((s) => s.estimates.find((e) => e.id === id))
  const updateEstimate = useEstimatesStore((s) => s.updateEstimate)
  const addFile = useEstimatesStore((s) => s.addFile)
  const canChangeStatus = useAuthStore((s) =>
    s.hasPermission('changeJobStatus'),
  )
  const canOpenEstimate = useAuthStore((s) => s.canOpenEstimate)
  const settings = useSettingsStore((s) => s.settings)
  const [form, setForm] = useState<AcceptanceFormData | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  useEffect(() => {
    if (estimate && !canOpenEstimate(estimate)) {
      navigate('/', { replace: true })
    }
  }, [estimate, canOpenEstimate, navigate])

  useEffect(() => {
    if (!estimate) return
    setForm(
      buildAcceptanceDraft(estimate, settings, estimate.acceptance ?? null),
    )
  }, [estimate?.id, settings])

  const totals = useMemo(
    () => (estimate ? computeTotals(estimate) : null),
    [estimate],
  )
  const scope = useMemo(
    () => (estimate ? acceptanceScopeSummary(estimate) : null),
    [estimate],
  )

  if (!estimate || !form || !totals || !scope) {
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

  const patch = (partial: Partial<AcceptanceFormData>) => {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev))
    setError('')
    setStatusMsg('')
  }

  const replaceForm = (next: AcceptanceFormData) => {
    setForm(next)
    setError('')
    setStatusMsg('')
  }

  const persistDraft = () => {
    updateEstimate(estimate.id, { acceptance: form })
  }

  const buildPdfBlob = (data: AcceptanceFormData) =>
    pdf(
      <AcceptanceDocument
        estimate={estimate}
        settings={settings}
        form={data}
      />,
    ).toBlob()

  const fileName = `acceptance-${slugify(estimate.customer.name || estimate.id)}.pdf`

  /**
   * Save acceptance PDF into the estimate Files card (for sending to customer).
   * Customer signature line stays blank until they return a signed copy.
   */
  const savePdfForCustomer = async () => {
    if (!businessSigned(form)) {
      setError('Business must sign before saving the PDF for the customer.')
      return
    }
    setSaving(true)
    setError('')
    setStatusMsg('')
    try {
      const prepared: AcceptanceFormData = {
        ...form,
        sentForSignatureAt: form.sentForSignatureAt ?? Date.now(),
        // Customer signs on the returned copy — keep line blank on this PDF.
        customerSignatureDataUrl: form.completedAt
          ? form.customerSignatureDataUrl
          : '',
        customerReturnedOffline: form.completedAt
          ? form.customerReturnedOffline
          : false,
        completedAt: form.completedAt,
      }
      const pdfForm = form.completedAt ? form : prepared
      if (!form.completedAt) {
        updateEstimate(estimate.id, {
          acceptance: prepared,
          ...(canChangeStatus
            ? {
                status:
                  estimate.status === 'draft' ? 'sent' : estimate.status,
              }
            : {}),
        })
        setForm(prepared)
      } else {
        updateEstimate(estimate.id, { acceptance: form })
      }

      const blob = await buildPdfBlob(pdfForm)
      const file = await jobFileFromBlob(blob, {
        name: fileName,
        kind: 'acceptance',
        note: form.completedAt
          ? 'Acceptance PDF'
          : 'PDF for customer to sign — download from Files to email or print',
      })
      addFile(estimate.id, file)
      setStatusMsg('Saved to Files on this estimate')
      navigate(`/estimate/${estimate.id}#job-files`)
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not save acceptance PDF',
      )
    } finally {
      setSaving(false)
    }
  }

  /** Download a copy for email / print without requiring Files. */
  const downloadPdfForCustomer = async () => {
    if (!businessSigned(form)) {
      setError('Business must sign before downloading the PDF.')
      return
    }
    setSaving(true)
    setError('')
    setStatusMsg('')
    try {
      const forCustomer: AcceptanceFormData = {
        ...form,
        customerSignatureDataUrl: form.completedAt
          ? form.customerSignatureDataUrl
          : '',
        customerReturnedOffline: form.completedAt
          ? Boolean(form.customerReturnedOffline)
          : false,
      }
      const blob = await buildPdfBlob(forCustomer)
      downloadBlob(blob, fileName)
      setStatusMsg('PDF downloaded')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not download acceptance PDF',
      )
    } finally {
      setSaving(false)
    }
  }

  /** Customer signed/returned → mark estimate accepted. */
  const markAccepted = async () => {
    if (!canChangeStatus) {
      setError('Only Admin (or a role with status permission) can mark accepted.')
      return
    }
    if (!readyToAccept(form)) {
      setError(
        'Record the customer signature or check that a signed copy was returned.',
      )
      return
    }
    if (!canMarkBidAccepted(estimate)) {
      setError(
        'Choose the lumber type on the estimate (Floor options → Accept lumber) before marking this bid accepted.',
      )
      return
    }
    setSaving(true)
    setError('')
    setStatusMsg('')
    try {
      const completed: AcceptanceFormData = {
        ...form,
        sentForSignatureAt: form.sentForSignatureAt ?? Date.now(),
        customerSignedAt:
          form.customerSignedAt ||
          (form.customerReturnedOffline ? todayIso() : form.customerSignedAt),
        completedAt: Date.now(),
      }
      updateEstimate(estimate.id, {
        acceptance: completed,
        status: 'accepted',
      })
      setForm(completed)

      const blob = await buildPdfBlob(completed)
      const file = await jobFileFromBlob(blob, {
        name: fileName.replace('.pdf', '-accepted.pdf'),
        kind: 'acceptance',
        note: form.customerReturnedOffline
          ? 'Accepted — signed copy returned (email/physical)'
          : 'Accepted — both parties signed',
      })
      addFile(estimate.id, file)
      navigate(`/estimate/${estimate.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save acceptance PDF')
    } finally {
      setSaving(false)
    }
  }

  const bizOk = businessSigned(form)
  const custOk = customerAcknowledged(form)
  const accepted = Boolean(form.completedAt)
  const awaitingCustomer = Boolean(form.sentForSignatureAt) && !accepted

  const fieldClass =
    'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => {
              persistDraft()
              navigate(`/estimate/${estimate.id}`)
            }}
          >
            ← Estimate
          </Button>
          <div>
            <h1 className="font-display text-2xl font-bold text-cream">
              Bid acceptance
            </h1>
            {awaitingCustomer ? (
              <p className="mt-0.5 text-xs text-gold/80">
                Sent for customer signature — mark accepted when signed copy
                returns
              </p>
            ) : accepted ? (
              <p className="mt-0.5 text-xs text-emerald-400/80">Accepted</p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusMsg ? (
            <span className="text-xs text-cream/50">{statusMsg}</span>
          ) : null}
          <Button variant="secondary" onClick={persistDraft}>
            Save draft
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              persistDraft()
              navigate(`/estimate/${estimate.id}/acceptance/preview`)
            }}
          >
            View form
          </Button>
          <Button
            onClick={() => void savePdfForCustomer()}
            disabled={saving || !bizOk}
            title={
              !bizOk
                ? 'Business signature required'
                : 'Save .pdf into Files on this estimate'
            }
          >
            {saving ? 'Saving…' : 'Save PDF to Files'}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void downloadPdfForCustomer()}
            disabled={saving || !bizOk}
            title={
              !bizOk
                ? 'Business signature required'
                : 'Download .pdf to email or print'
            }
          >
            Download PDF
          </Button>
          {canChangeStatus ? (
            <Button
              variant="secondary"
              onClick={() => void markAccepted()}
              disabled={
                saving ||
                !readyToAccept(form) ||
                accepted ||
                !canMarkBidAccepted(estimate)
              }
              title={
                !canMarkBidAccepted(estimate)
                  ? 'Accept lumber on the estimate first'
                  : !bizOk
                    ? 'Business must sign first'
                    : !custOk
                      ? 'Add customer signature or mark returned'
                      : 'Mark estimate accepted'
              }
            >
              {saving ? 'Working…' : 'Mark accepted'}
            </Button>
          ) : null}
        </div>
      </div>

      {requiresLumberChoice(estimate) && !canMarkBidAccepted(estimate) ? (
        <p className="mb-4 rounded-[4px] border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Floor options are on this bid — accept the chosen lumber on the
          estimate before marking accepted.
        </p>
      ) : null}

      {error ? (
        <p className="mb-4 rounded-[4px] border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="space-y-5">
        <Card
          id="acceptance-parties"
          title="Hardwood Flooring Acceptance"
          variant="section"
          description="Business signs first, then Save PDF to Files. Download from Files (or use Download PDF) to email or print for the customer. When they sign and return it, mark accepted."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label>Business</Label>
              <pre className="whitespace-pre-wrap rounded-[4px] border border-cream/10 bg-dark/40 px-3 py-2 text-sm text-cream/80">
                {companyPartyText(settings.company)}
              </pre>
            </div>
            <div>
              <Label>Customer</Label>
              <pre className="whitespace-pre-wrap rounded-[4px] border border-cream/10 bg-dark/40 px-3 py-2 text-sm text-cream/80">
                {customerPartyText(estimate)}
              </pre>
            </div>
          </div>
        </Card>

        <Card id="acceptance-scope" title="Scope" variant="section">
          <p className="mb-3 text-sm text-cream/70">
            {scope.jobType}{' '}
            <span className="font-semibold text-cream">
              {scope.squareFeet.toLocaleString('en-US')} sq ft
            </span>{' '}
            hardwood floors at{' '}
            <span className="font-semibold text-cream">{scope.address}</span>.
          </p>
          <BulletTextArea
            label="Includes (from Bid Worksheet)"
            rows={4}
            minHeightClass="min-h-24"
            value={form.scopeIncludes}
            onValueChange={(v) => patch({ scopeIncludes: v })}
          />
          <p className="mt-1 text-xs text-cream/40">
            Mirrors this job&apos;s Bid Worksheet lines (updates when you reopen
            until the form is sent or completed).
          </p>
        </Card>

        <Card id="acceptance-timeline-price" title="Timeline & price" variant="section">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Start</Label>
              <div className={fieldClass}>
                {formatDate(estimate.dates.startDate)}
              </div>
            </div>
            <div>
              <Label>Complete</Label>
              <div className={fieldClass}>
                {formatDate(estimate.dates.completionDate)}
              </div>
            </div>
            <div>
              <Label>Contract total</Label>
              <div className={`${fieldClass} font-semibold text-gold`}>
                {formatAcceptanceMoney(totals.grandTotal)}
              </div>
            </div>
            <NumberField
              label="Deposit $"
              prefix="$"
              value={form.depositAmount}
              min={0}
              onValueChange={(v) => patch({ depositAmount: v })}
            />
          </div>
          <div className="mt-3">
            <BulletTextArea
              label="Progress payments"
              rows={2}
              minHeightClass="min-h-16"
              value={form.progressPayments}
              onValueChange={(v) => patch({ progressPayments: v })}
            />
          </div>
        </Card>

        <Card id="acceptance-payment" title="Payment terms" variant="section">
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              label="Due within (days)"
              value={form.paymentDueDays}
              min={0}
              step="1"
              onValueChange={(v) => patch({ paymentDueDays: v })}
            />
            <NumberField
              label="Late fee %"
              suffix="%"
              value={form.lateFeePercent}
              min={0}
              onValueChange={(v) => patch({ lateFeePercent: v })}
            />
          </div>
        </Card>

        {ACCEPTANCE_CLAUSE_SECTIONS.filter(
          ({ key }) => !isClauseOmitted(form, key),
        ).map(({ key, title }) => (
          <Card
            key={key}
            id={`acceptance-${key}`}
            title={title}
            variant="section"
            action={
              <button
                type="button"
                title={`Remove ${title}`}
                onClick={() => replaceForm(omitAcceptanceClause(form, key))}
                className="rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
              >
                Remove
              </button>
            }
          >
            <BulletTextArea
              rows={3}
              minHeightClass="min-h-20"
              value={form[key]}
              onValueChange={(v) => patch({ [key]: v })}
            />
          </Card>
        ))}

        {ACCEPTANCE_CLAUSE_SECTIONS.some(({ key }) =>
          isClauseOmitted(form, key),
        ) ? (
          <div className="rounded-[4px] border border-dashed border-cream/15 bg-deep/60 px-4 py-3">
            <p className="mb-2 text-[0.65rem] font-medium uppercase tracking-[0.18em] text-cream/45">
              Removed sections
            </p>
            <div className="flex flex-wrap gap-2">
              {ACCEPTANCE_CLAUSE_SECTIONS.filter(({ key }) =>
                isClauseOmitted(form, key),
              ).map(({ key, title }) => (
                <Button
                  key={key}
                  variant="ghost"
                  className="!px-2 !py-1 text-[0.65rem] uppercase tracking-[0.1em]"
                  onClick={() =>
                    replaceForm(restoreAcceptanceClause(form, key))
                  }
                >
                  + {title}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <Card
          id="acceptance-signatures"
          title="Signatures"
          variant="section"
          description="Only the business signs here first. Customer signs on the PDF you send; when it comes back, record the return below and mark accepted."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold">
                1 · Business
              </p>
              <TextField
                label="Business signer name"
                value={form.businessSignerName}
                onChange={(e) => patch({ businessSignerName: e.target.value })}
              />
              <TextField
                label="Date signed"
                type="date"
                value={form.businessSignedAt}
                onChange={(e) => patch({ businessSignedAt: e.target.value })}
              />
              <SignaturePad
                label="Business signature"
                value={form.businessSignatureDataUrl}
                onChange={(dataUrl) =>
                  patch({
                    businessSignatureDataUrl: dataUrl,
                    businessSignedAt: form.businessSignedAt || todayIso(),
                  })
                }
                onClear={() =>
                  patch({
                    businessSignatureDataUrl: '',
                    businessSignedAt: '',
                  })
                }
              />
            </div>
            <div className="space-y-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold">
                2 · Customer (after return)
              </p>
              <label className="flex cursor-pointer items-start gap-3 rounded-[4px] border border-cream/10 bg-dark/30 px-3 py-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={Boolean(form.customerReturnedOffline)}
                  onChange={(e) =>
                    patch({
                      customerReturnedOffline: e.target.checked,
                      customerSignedAt:
                        e.target.checked && !form.customerSignedAt
                          ? todayIso()
                          : form.customerSignedAt,
                    })
                  }
                />
                <span className="text-sm text-cream/80">
                  Signed copy returned via email or physical delivery
                  <span className="mt-0.5 block text-xs text-cream/45">
                    Upload the returned PDF under Files if you have it. Optional:
                    capture an on-screen signature below instead.
                  </span>
                </span>
              </label>
              <TextField
                label="Customer signer name"
                value={form.customerSignerName}
                onChange={(e) => patch({ customerSignerName: e.target.value })}
              />
              <TextField
                label="Date signed / returned"
                type="date"
                value={form.customerSignedAt}
                onChange={(e) => patch({ customerSignedAt: e.target.value })}
              />
              <SignaturePad
                label="Customer signature (optional if returned offline)"
                value={form.customerSignatureDataUrl}
                onChange={(dataUrl) =>
                  patch({
                    customerSignatureDataUrl: dataUrl,
                    customerSignedAt: form.customerSignedAt || todayIso(),
                    customerReturnedOffline: false,
                  })
                }
                onClear={() =>
                  patch({
                    customerSignatureDataUrl: '',
                    customerSignedAt: form.customerReturnedOffline
                      ? form.customerSignedAt
                      : '',
                  })
                }
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
