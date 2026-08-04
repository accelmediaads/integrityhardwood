import { useMemo, useState } from 'react'
import type { Settings } from '../../types/settings'
import type { FinishedJobInput } from '../../services/finishedJob'
import { isFlooringLumber, lumberDisplayLabel } from '../../services/lumber'
import { Button } from '../../ui/Button'
import { NumberField, TextField } from '../../ui/inputs'
import { todayIso } from '../../utils/date'
import { formatPhoneNumber } from '../../utils/phone'

const selectClass =
  'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

interface AddFinishedJobModalProps {
  settings: Settings
  onSave: (input: FinishedJobInput) => void
  onClose: () => void
}

export function AddFinishedJobModal({
  settings,
  onSave,
  onClose,
}: AddFinishedJobModalProps) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [zip, setZip] = useState('')
  const [startDate, setStartDate] = useState('')
  const [completionDate, setCompletionDate] = useState(() => todayIso())
  const [squareFeet, setSquareFeet] = useState(0)
  const [price, setPrice] = useState(0)
  const [lumber, setLumber] = useState('')
  const [finish, setFinish] = useState('')
  const [jobType, setJobType] = useState(
    () => settings.jobTypes[0] ?? 'Install',
  )
  const [lumberMaterialId, setLumberMaterialId] = useState('')
  const [finishMaterialId, setFinishMaterialId] = useState('')
  const [error, setError] = useState('')

  const lumberOptions = useMemo(
    () =>
      settings.materialCatalog
        .filter((m) => m.category === 'lumber' && isFlooringLumber(m))
        .slice()
        .sort((a, b) =>
          lumberDisplayLabel(
            a.species ?? a.name,
            a.grade ?? '',
            a.widthIn,
          ).localeCompare(
            lumberDisplayLabel(
              b.species ?? b.name,
              b.grade ?? '',
              b.widthIn,
            ),
          ),
        ),
    [settings.materialCatalog],
  )

  const finishOptions = useMemo(
    () =>
      settings.materialCatalog
        .filter(
          (m) =>
            m.category === 'finish' ||
            m.category.startsWith('loba') ||
            m.category.startsWith('pallmann') ||
            /finish|sealer|oil|stain/i.test(m.category) ||
            /finish|sealer|oil|stain/i.test(m.name),
        )
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [settings.materialCatalog],
  )

  const submit = () => {
    if (!name.trim()) {
      setError('Customer name is required.')
      return
    }
    if (!completionDate.trim()) {
      setError('Completion date is required.')
      return
    }
    if (price < 0) {
      setError('Price cannot be negative.')
      return
    }
    onSave({
      customer: {
        name,
        phone,
        email,
        address,
        city,
        state,
        zip,
      },
      startDate,
      completionDate,
      squareFeet,
      price,
      lumber,
      finish,
      jobType,
      lumberMaterialId: lumberMaterialId || undefined,
      finishMaterialId: finishMaterialId || undefined,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-finished-job-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[4px] border border-cream/15 bg-deep p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="add-finished-job-title"
              className="font-display text-xl font-bold text-cream"
            >
              Add finished job
            </h2>
            <p className="mt-1 text-sm text-cream/50">
              Enter an old job for records and maintenance follow-up.
            </p>
          </div>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>

        {error ? (
          <p className="mb-3 rounded-[4px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        <div className="space-y-5">
          <fieldset className="space-y-3">
            <legend className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold">
              Customer
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                className="sm:col-span-2"
                label="Name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
                autoFocus
              />
              <TextField
                label="Phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={formatPhoneNumber(phone)}
                onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
              />
              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                className="sm:col-span-2"
                label="Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <TextField
                label="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="State"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                />
                <TextField
                  label="ZIP"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold">
              Job
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                  Job type
                </label>
                <select
                  className={selectClass}
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value)}
                >
                  {settings.jobTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <NumberField
                label="Square feet"
                value={squareFeet}
                min={0}
                onValueChange={setSquareFeet}
              />
              <TextField
                label="Start date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <TextField
                label="Completion date"
                type="date"
                value={completionDate}
                onChange={(e) => {
                  setCompletionDate(e.target.value)
                  setError('')
                }}
              />
              <NumberField
                className="sm:col-span-2"
                label="Price (contract total)"
                prefix="$"
                value={price}
                min={0}
                onValueChange={setPrice}
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-gold">
              Lumber & finish
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Lumber"
                placeholder="e.g. Select Red Oak 3.25″"
                value={lumber}
                onChange={(e) => setLumber(e.target.value)}
              />
              <div>
                <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                  Catalog lumber (optional)
                </label>
                <select
                  className={selectClass}
                  value={lumberMaterialId}
                  onChange={(e) => {
                    const id = e.target.value
                    setLumberMaterialId(id)
                    const def = lumberOptions.find((m) => m.id === id)
                    if (def && !lumber.trim()) {
                      setLumber(
                        lumberDisplayLabel(
                          def.species ?? def.name,
                          def.grade ?? '',
                          def.widthIn,
                        ),
                      )
                    }
                  }}
                >
                  <option value="">—</option>
                  {lumberOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lumberDisplayLabel(
                        m.species ?? m.name,
                        m.grade ?? '',
                        m.widthIn,
                      )}
                    </option>
                  ))}
                </select>
              </div>
              <TextField
                label="Finish"
                placeholder="e.g. LOBA 2K Supra Amber"
                value={finish}
                onChange={(e) => setFinish(e.target.value)}
              />
              <div>
                <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
                  Catalog finish (optional)
                </label>
                <select
                  className={selectClass}
                  value={finishMaterialId}
                  onChange={(e) => {
                    const id = e.target.value
                    setFinishMaterialId(id)
                    const def = finishOptions.find((m) => m.id === id)
                    if (def && !finish.trim()) {
                      setFinish(def.name)
                    }
                  }}
                >
                  <option value="">—</option>
                  {finishOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Add finished job</Button>
        </div>
      </div>
    </div>
  )
}
