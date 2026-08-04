import type { AcceptanceDefaults } from '../../types/settings'
import { buildDefaultAcceptanceDefaults } from '../../services/acceptanceForm'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { BulletTextArea } from '../../ui/BulletTextArea'
import { NumberField } from '../../ui/inputs'

const CLAUSE_FIELDS: Array<{
  key: keyof Pick<
    AcceptanceDefaults,
    | 'scopeIncludes'
    | 'progressPayments'
    | 'warranty'
    | 'changes'
    | 'liability'
    | 'insurance'
    | 'subcontractors'
    | 'termination'
    | 'cleanup'
  >
  label: string
  rows?: number
}> = [
  { key: 'scopeIncludes', label: 'Scope includes (fallback if a job has no bid lines)', rows: 4 },
  { key: 'progressPayments', label: 'Progress payments', rows: 3 },
  { key: 'warranty', label: 'Warranties', rows: 3 },
  { key: 'changes', label: 'Changes', rows: 3 },
  { key: 'liability', label: 'Liability', rows: 3 },
  { key: 'insurance', label: 'Insurance', rows: 3 },
  { key: 'subcontractors', label: 'Subcontractors', rows: 3 },
  { key: 'termination', label: 'Termination', rows: 3 },
  { key: 'cleanup', label: 'Cleanup', rows: 3 },
]

interface AcceptanceDefaultsSectionProps {
  value: AcceptanceDefaults
  onChange: (next: AcceptanceDefaults) => void
}

export function AcceptanceDefaultsSection({
  value,
  onChange,
}: AcceptanceDefaultsSectionProps) {
  const patch = (partial: Partial<AcceptanceDefaults>) => {
    onChange({ ...value, ...partial })
  }

  return (
    <Card
      id="acceptance-defaults"
      title="Acceptance form"
      description="Default wording seeded into new bid acceptance forms. Scope includes comes from each job’s Bid Worksheet lines; the scope field below is only a fallback when a job has none. Other per-estimate edits stay on that job."
      action={
        <Button
          variant="secondary"
          onClick={() => {
            if (
              window.confirm(
                'Reset acceptance defaults to the built-in company wording?',
              )
            ) {
              onChange(buildDefaultAcceptanceDefaults())
            }
          }}
        >
          Reset clauses
        </Button>
      }
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <NumberField
          label="Default deposit %"
          suffix="%"
          value={
            value.depositPercent > 1
              ? value.depositPercent
              : Math.round(value.depositPercent * 1000) / 10
          }
          min={0}
          max={100}
          onValueChange={(v) =>
            patch({ depositPercent: Math.min(100, Math.max(0, v)) / 100 })
          }
        />
        <NumberField
          label="Payment due (days)"
          value={value.paymentDueDays}
          min={0}
          step="1"
          onValueChange={(v) => patch({ paymentDueDays: v })}
        />
        <NumberField
          label="Late fee %"
          suffix="%"
          value={value.lateFeePercent}
          min={0}
          onValueChange={(v) => patch({ lateFeePercent: v })}
        />
      </div>

      <div className="space-y-4">
        {CLAUSE_FIELDS.map(({ key, label, rows = 3 }) => (
          <BulletTextArea
            key={key}
            label={label}
            rows={rows}
            minHeightClass="min-h-20"
            value={value[key]}
            onValueChange={(v) => patch({ [key]: v })}
          />
        ))}
      </div>
    </Card>
  )
}
