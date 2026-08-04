import type { Estimate } from '../../types/estimate'
import type { Settings } from '../../types/settings'
import { computeTotals, formatHours, formatMoney } from '../../services/calc'
import {
  hasFloorOptionCompare,
  resolveFloorOptionTotals,
} from '../../services/floorOptions'
import {
  resolveAspectTotals,
  resolveScenarioTotals,
} from '../../services/jobAspects'
import { Card } from '../../ui/Card'
import { NumberField } from '../../ui/inputs'

interface TotalsSidebarProps {
  estimate: Estimate
  settings: Settings
  onChange: (patch: Partial<Estimate>) => void
}

function Row({
  label,
  value,
  emphasize,
  hint,
}: {
  label: string
  value: string
  emphasize?: boolean
  hint?: string
}) {
  return (
    <div
      className={`flex items-center justify-between py-1 ${
        emphasize
          ? 'font-display text-lg font-bold text-gold'
          : 'text-sm text-cream/70'
      }`}
    >
      <span>
        {label}
        {hint ? (
          <span className="ml-1 text-xs font-normal text-cream/40">{hint}</span>
        ) : null}
      </span>
      <span>{value}</span>
    </div>
  )
}

export function TotalsSidebar({
  estimate,
  settings,
  onChange,
}: TotalsSidebarProps) {
  const totals = computeTotals(estimate)
  const compareReady = hasFloorOptionCompare(estimate)
  const floorOptionTotals = compareReady
    ? resolveFloorOptionTotals(estimate, settings)
    : []
  const aspectPackages = resolveAspectTotals(estimate)
  const scenarios = resolveScenarioTotals(estimate)
  // Aspect packages (room job types) take priority over Install/Refinish scenarios.
  const showAspectPricing =
    aspectPackages.showAspectPricing && !compareReady
  const showScenarioPricing =
    scenarios.showScenarioPricing && !compareReady && !showAspectPricing

  return (
    <div className="space-y-5">
      <Card id="adjustments" title="Adjustments" variant="section">
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="Labor Rate"
            prefix="$"
            value={estimate.areaHourlyRate}
            min={0}
            onValueChange={(v) =>
              onChange({
                areaHourlyRate: v,
                lineItems: estimate.lineItems.map((item) => ({
                  ...item,
                  hourlyRate: v,
                })),
              })
            }
          />
          <NumberField
            label="Weaves"
            value={estimate.weaves}
            min={0}
            step="1"
            onValueChange={(v) => onChange({ weaves: v })}
          />
          <NumberField
            label="Weave Hrs (each)"
            suffix="hrs"
            value={estimate.hoursPerWeave}
            min={0}
            onValueChange={(v) => onChange({ hoursPerWeave: v })}
          />
          <NumberField
            label="Complexity"
            suffix="%"
            value={estimate.complexity ?? 0}
            min={0}
            onValueChange={(v) => onChange({ complexity: v })}
          />
          <NumberField
            label="Tax (materials)"
            suffix="%"
            value={estimate.taxRate}
            min={0}
            onValueChange={(v) => onChange({ taxRate: v })}
          />
          <NumberField
            label="Waste"
            suffix="%"
            value={estimate.wasteFactor}
            min={0}
            onValueChange={(v) => onChange({ wasteFactor: v })}
          />
          <NumberField
            label="Minimum Charge"
            prefix="$"
            value={estimate.minimumCharge}
            min={0}
            onValueChange={(v) => onChange({ minimumCharge: v })}
          />
        </div>
      </Card>

      <Card
        id="totals"
        title={compareReady ? 'Worksheet Totals' : 'Totals'}
        variant="section"
        collapsedSummary={
          compareReady
            ? `${floorOptionTotals.length} floor options`
            : formatMoney(totals.grandTotal)
        }
      >
        <Row
          label={`Labor (${formatHours(totals.worksheetHours)} hrs)`}
          value={formatMoney(totals.worksheetLaborTotal)}
        />
        {totals.weaveLaborTotal > 0 ? (
          <Row
            label={`Weaves (${estimate.weaves} × ${formatHours(
              estimate.hoursPerWeave,
            )} = ${formatHours(totals.weaveHours)} hrs)`}
            value={formatMoney(totals.weaveLaborTotal)}
          />
        ) : null}
        {totals.areaComplexityLaborTotal > 0 ? (
          <Row
            label={`Area complexity (${formatHours(
              totals.areaComplexityHours,
            )} hrs)`}
            value={formatMoney(totals.areaComplexityLaborTotal)}
          />
        ) : null}
        {totals.complexityLaborTotal > 0 ? (
          <Row
            label={`Complexity (${totals.complexityPercent}% = ${formatHours(
              totals.complexityHours,
            )} hrs)`}
            value={formatMoney(totals.complexityLaborTotal)}
          />
        ) : null}
        {totals.catalogMaterialsTotal > 0 &&
        totals.worksheetMaterialsTotal > 0 ? (
          <>
            <Row
              label="Materials (worksheet)"
              value={formatMoney(totals.worksheetMaterialsTotal)}
            />
            <Row
              label="Materials (catalog)"
              value={formatMoney(totals.catalogMaterialsTotal)}
            />
          </>
        ) : (
          <Row label="Materials" value={formatMoney(totals.materialsTotal)} />
        )}
        <div className="my-2 border-t border-cream/10" />
        <Row label="Subtotal" value={formatMoney(totals.subtotal)} />
        {totals.taxAmount > 0 ? (
          <Row
            label={`Tax on materials (${estimate.taxRate}%)`}
            value={formatMoney(totals.taxAmount)}
          />
        ) : null}
        {totals.minimumAdjustment > 0 ? (
          <Row
            label="Minimum adjustment"
            value={formatMoney(totals.minimumAdjustment)}
          />
        ) : null}
        <div className="my-2 border-t border-gold/40" />
        {compareReady ? (
          <>
            <p className="mb-2 text-xs text-cream/40">
              Bid shows floor option totals (below). Worksheet total uses
              materials on this estimate.
            </p>
            <Row
              label="Worksheet total"
              value={formatMoney(totals.grandTotal)}
            />
            <div className="my-2 border-t border-cream/10" />
            {floorOptionTotals.map((opt) => (
              <Row
                key={opt.id}
                label={opt.label}
                value={formatMoney(opt.grandTotal)}
                emphasize
              />
            ))}
          </>
        ) : (
          <Row
            label="Grand Total"
            value={formatMoney(totals.grandTotal)}
            emphasize
          />
        )}
        {showScenarioPricing ? (
          <>
            <div className="my-2 border-t border-cream/10" />
            <p className="mb-1 text-[0.65rem] uppercase tracking-[0.14em] text-cream/40">
              Room options
            </p>
            {scenarios.scenarios.map((row) => (
              <Row
                key={row.id}
                label={row.label}
                value={formatMoney(row.amount)}
                emphasize={row.id === 'combined'}
              />
            ))}
          </>
        ) : null}
        {showAspectPricing ? (
          <>
            <div className="my-2 border-t border-cream/10" />
            <p className="mb-1 text-[0.65rem] uppercase tracking-[0.14em] text-cream/40">
              Bid packages
            </p>
            {aspectPackages.groups.flatMap((group) => {
              const priced = group.aspects
              if (priced.length === 0) return []
              const showHeader =
                group.id != null &&
                aspectPackages.groups.some((g) => g.id != null)
              return [
                ...(showHeader
                  ? [
                      <p
                        key={`grp-${group.id}`}
                        className="mb-0.5 mt-2 text-[0.6rem] uppercase tracking-[0.14em] text-gold/80"
                      >
                        {group.label}
                      </p>,
                    ]
                  : []),
                ...priced.map((a) => (
                  <Row
                    key={a.id}
                    label={a.label}
                    value={formatMoney(a.amount)}
                    hint={
                      a.optional
                        ? a.included
                          ? '(in default)'
                          : '(add-on)'
                        : undefined
                    }
                  />
                )),
              ]
            })}
            <Row
              label="Without optional"
              value={formatMoney(aspectPackages.requiredOnlyTotal)}
            />
            {aspectPackages.defaultPackageTotal !==
            aspectPackages.fullScopeTotal ? (
              <Row
                label="Default package"
                value={formatMoney(aspectPackages.defaultPackageTotal)}
              />
            ) : null}
            <Row
              label="Full scope"
              value={formatMoney(aspectPackages.fullScopeTotal)}
              emphasize
            />
          </>
        ) : null}
      </Card>
    </div>
  )
}
