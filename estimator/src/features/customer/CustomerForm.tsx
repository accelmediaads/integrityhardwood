import type { Customer, EstimateDates, JobInfo } from '../../types/estimate'
import { Card } from '../../ui/Card'
import { Label, NumberField, TextField } from '../../ui/inputs'
import { formatPhoneNumber } from '../../utils/phone'

interface CustomerFormProps {
  customer: Customer
  dates: EstimateDates
  job: JobInfo
  jobTypes: string[]
  /** When true, square footage is derived from Areas and shown read-only. */
  sqFtLocked?: boolean
  computedSqFt?: number
  /** When true, floor type is derived from lumber materials and shown read-only. */
  floorTypeLocked?: boolean
  onCustomerChange: (patch: Partial<Customer>) => void
  onDatesChange: (patch: Partial<EstimateDates>) => void
  onJobChange: (patch: Partial<JobInfo>) => void
}

export function CustomerForm({
  customer,
  dates,
  job,
  jobTypes,
  sqFtLocked = false,
  computedSqFt = 0,
  floorTypeLocked = false,
  onCustomerChange,
  onDatesChange,
  onJobChange,
}: CustomerFormProps) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card id="customer" title="Customer" variant="section">
        <div className="grid gap-3">
          <TextField
            label="Name"
            value={customer.name}
            onChange={(e) => onCustomerChange({ name: e.target.value })}
          />
          <TextField
            label="Street Address"
            value={customer.address}
            onChange={(e) => onCustomerChange({ address: e.target.value })}
          />
          <div className="grid grid-cols-6 gap-3">
            <TextField
              className="col-span-3"
              label="City"
              value={customer.city}
              onChange={(e) => onCustomerChange({ city: e.target.value })}
            />
            <TextField
              className="col-span-1"
              label="State"
              value={customer.state}
              onChange={(e) => onCustomerChange({ state: e.target.value })}
            />
            <TextField
              className="col-span-2"
              label="ZIP"
              value={customer.zip}
              onChange={(e) => onCustomerChange({ zip: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={formatPhoneNumber(customer.phone)}
              onChange={(e) =>
                onCustomerChange({ phone: formatPhoneNumber(e.target.value) })
              }
            />
            <TextField
              label="Email"
              type="email"
              value={customer.email}
              onChange={(e) => onCustomerChange({ email: e.target.value })}
            />
          </div>
        </div>
      </Card>

      <div className="grid gap-5">
        <Card id="dates" title="Dates" variant="section">
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="Estimate"
              type="date"
              value={dates.estimateDate}
              onChange={(e) => onDatesChange({ estimateDate: e.target.value })}
            />
            <TextField
              label="Start"
              type="date"
              value={dates.startDate}
              onChange={(e) => onDatesChange({ startDate: e.target.value })}
            />
            <TextField
              label="Completion"
              type="date"
              value={dates.completionDate}
              onChange={(e) => onDatesChange({ completionDate: e.target.value })}
            />
          </div>
        </Card>

        <Card id="job" title="Job" variant="section">
          <div className="grid gap-3">
            <div>
              <Label htmlFor="job-type">Job Type</Label>
              <select
                id="job-type"
                value={job.jobType}
                onChange={(e) => onJobChange({ jobType: e.target.value })}
                className="w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25"
              >
                {job.jobType && !jobTypes.includes(job.jobType) ? (
                  <option value={job.jobType}>{job.jobType}</option>
                ) : null}
                {job.jobType ? null : <option value="">Select…</option>}
                {jobTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {sqFtLocked ? (
                <div>
                  <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                    Square Feet
                  </label>
                  <div className="rounded-[4px] border border-cream/10 bg-dark/30 px-3 py-2 text-sm text-cream">
                    {computedSqFt.toLocaleString('en-US')}
                    <span className="ml-1 text-xs text-cream/40">
                      from areas
                    </span>
                  </div>
                </div>
              ) : (
                <NumberField
                  label="Square Feet"
                  value={job.squareFeet}
                  min={0}
                  onValueChange={(v) => onJobChange({ squareFeet: v })}
                />
              )}
              {floorTypeLocked ? (
                <div>
                  <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                    Floor Type
                  </label>
                  <div className="truncate rounded-[4px] border border-cream/10 bg-dark/30 px-3 py-2 text-sm text-cream">
                    {job.floorType || '—'}
                    <span className="ml-1 text-xs text-cream/40">
                      from materials
                    </span>
                  </div>
                </div>
              ) : (
                <TextField
                  label="Floor Type"
                  value={job.floorType}
                  placeholder="e.g. Red Oak 2 1/4"
                  onChange={(e) => onJobChange({ floorType: e.target.value })}
                />
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
