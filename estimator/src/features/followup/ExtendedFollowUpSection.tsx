import type { ExtendedFollowUp } from '../../types/estimate'
import { EXTENDED_FOLLOW_UP_CATEGORIES } from '../../types/estimate'
import { EMPTY_EXTENDED_FOLLOW_UP } from '../../services/followUp'
import { Card } from '../../ui/Card'
import { Label, TextArea, TextField } from '../../ui/inputs'
import { Button } from '../../ui/Button'

interface ExtendedFollowUpSectionProps {
  value: ExtendedFollowUp | undefined
  onChange: (next: ExtendedFollowUp | undefined) => void
  /** Refresh materials + labor from current Settings (deferred bids). */
  onUpdatePricing?: () => void
  pricingStatus?: string
  /**
   * When the job is done, defaults to Maintenance (re-oil in 3 years) and
   * uses completed-job copy.
   */
  context?: 'default' | 'completed-job'
}

export function ExtendedFollowUpSection({
  value,
  onChange,
  onUpdatePricing,
  pricingStatus,
  context = 'default',
}: ExtendedFollowUpSectionProps) {
  const active = Boolean(value?.inquireDate)
  const draft = value ?? EMPTY_EXTENDED_FOLLOW_UP
  const isDeferred = draft.category === 'Deferred bid'
  const forCompleted = context === 'completed-job'

  const enable = () => {
    const inThreeYears = new Date()
    inThreeYears.setFullYear(inThreeYears.getFullYear() + 3)
    const y = inThreeYears.getFullYear()
    const m = String(inThreeYears.getMonth() + 1).padStart(2, '0')
    const d = String(inThreeYears.getDate()).padStart(2, '0')
    onChange(
      forCompleted
        ? {
            category: 'Maintenance',
            inquireDate: `${y}-${m}-${d}`,
            description: 'Re-oil inquiry',
          }
        : {
            category: 'Deferred bid',
            inquireDate: `${y}-${m}-${d}`,
            description: '',
          },
    )
  }

  const clear = () => onChange(undefined)

  const patch = (partial: Partial<ExtendedFollowUp>) => {
    const next: ExtendedFollowUp = { ...draft, ...partial }
    if (
      partial.inquireDate !== undefined &&
      partial.inquireDate !== draft.inquireDate
    ) {
      next.completedAt = undefined
    }
    if (!next.inquireDate) {
      onChange(undefined)
      return
    }
    onChange(next)
  }

  return (
    <Card
      id="extended-follow-up"
      title={forCompleted ? 'Schedule follow-up' : 'Extended follow-up'}
      variant="section"
      description={
        forCompleted
          ? 'Re-oil, refinish, or other outreach after this completed job.'
          : 'Long-horizon outreach — this October, next year, wash & re-oil in 3 years.'
      }
      action={
        active ? (
          <Button variant="ghost" className="text-red-400" onClick={clear}>
            Clear
          </Button>
        ) : (
          <Button variant="secondary" onClick={enable}>
            + Schedule
          </Button>
        )
      }
    >
      {!active ? (
        <p className="text-sm text-cream/50">
          {forCompleted
            ? 'No follow-up scheduled. Add re-oil (≈3 years), refinish (≈7 years), or a custom inquire date.'
            : 'No extended follow-up. Schedule one when a customer wants to wait — seasonal work, deferred bids, or maintenance years out.'}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ext-fu-category">Category</Label>
            <select
              id="ext-fu-category"
              value={
                (EXTENDED_FOLLOW_UP_CATEGORIES as readonly string[]).includes(
                  draft.category,
                )
                  ? draft.category
                  : 'Other'
              }
              onChange={(e) => patch({ category: e.target.value })}
              className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25"
            >
              {EXTENDED_FOLLOW_UP_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <TextField
            id="ext-fu-inquire"
            label="Inquire starting"
            type="date"
            value={draft.inquireDate}
            onChange={(e) => patch({ inquireDate: e.target.value })}
          />
          <TextArea
            className="sm:col-span-2"
            id="ext-fu-description"
            label="Follow-up description"
            rows={3}
            minHeightClass="min-h-20"
            placeholder="e.g. Call about fall install; wash and re-oil in 3 years"
            value={draft.description}
            onChange={(e) => patch({ description: e.target.value })}
          />
          {isDeferred && onUpdatePricing ? (
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-[4px] border border-gold/20 bg-gold/5 px-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-cream">
                  Refresh pricing from current catalog &amp; labor rates
                </p>
                <p className="mt-0.5 text-xs text-cream/50">
                  Updates material and worksheet prices, and resets the estimate
                  date so the 30-day validity starts over.
                </p>
                {pricingStatus ? (
                  <p className="mt-1 text-xs text-gold">{pricingStatus}</p>
                ) : null}
              </div>
              <Button variant="secondary" onClick={onUpdatePricing}>
                Update pricing
              </Button>
            </div>
          ) : null}
          {draft.completedAt ? (
            <p className="sm:col-span-2 text-xs text-cream/40">
              Last inquired{' '}
              {new Date(draft.completedAt).toLocaleDateString('en-US')}. Changing
              the inquire date arms a new cycle.
            </p>
          ) : null}
        </div>
      )}
    </Card>
  )
}
