import type {
  BidCustomization,
  BidPresentationLine,
  JobInfo,
} from '../../types/estimate'
import type { BidLineTemplate } from '../../types/settings'
import { bidLinesFromSettings } from '../../services/bidLines'
import { createId } from '../../utils/id'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { BulletTextArea } from '../../ui/BulletTextArea'
import { TextField } from '../../ui/inputs'
import { DragHandle, SortableList, useRowSortable } from '../../ui/sortable'

interface BidDetailsSectionProps {
  job: JobInfo
  bid: BidCustomization
  bidLineTemplates: BidLineTemplate[]
  defaultTerms: string
  onJobChange: (patch: Partial<JobInfo>) => void
  onBidChange: (patch: Partial<BidCustomization>) => void
}

function BidLineCard({
  line,
  index,
  onUpdate,
  onDelete,
}: {
  line: BidPresentationLine
  index: number
  onUpdate: (id: string, patch: Partial<BidPresentationLine>) => void
  onDelete: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, style } = useRowSortable(line.id)

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-[4px] border border-cream/10 bg-dark/30 p-3 ${
        line.hidden ? 'opacity-50' : ''
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <DragHandle attributes={attributes} listeners={listeners} />
          <span className="text-xs text-cream/40">
            Line {index + 1}
            {line.hidden ? ' · hidden on bid' : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onUpdate(line.id, { hidden: !line.hidden })}
            className="rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-cream/50 transition hover:bg-cream/5 hover:text-gold"
          >
            {line.hidden ? 'Show on bid' : 'Hide on bid'}
          </button>
          <button
            type="button"
            onClick={() => onDelete(line.id)}
            className="rounded px-2 py-1 text-[0.65rem] uppercase tracking-[0.1em] text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="space-y-2">
        <TextField
          label="Title"
          value={line.title}
          placeholder="Line title"
          onChange={(e) => onUpdate(line.id, { title: e.target.value })}
        />
        <BulletTextArea
          label="Description"
          rows={2}
          minHeightClass="min-h-16"
          value={line.description}
          placeholder="Optional scope details"
          onValueChange={(v) => onUpdate(line.id, { description: v })}
        />
      </div>
    </div>
  )
}

export function BidDetailsSection({
  job,
  bid,
  bidLineTemplates,
  defaultTerms,
  onJobChange,
  onBidChange,
}: BidDetailsSectionProps) {
  const lines = bid.lines ?? []

  const setLines = (next: BidPresentationLine[]) => {
    onBidChange({ lines: next })
  }

  const updateLine = (id: string, patch: Partial<BidPresentationLine>) => {
    setLines(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  }

  const resetFromSettings = () => {
    onBidChange({ lines: bidLinesFromSettings(bidLineTemplates) })
  }

  const addLine = () => {
    setLines([
      ...lines,
      { id: createId('bl'), title: 'New bid line', description: '' },
    ])
  }

  const deleteLine = (id: string) => {
    setLines(lines.filter((line) => line.id !== id))
  }

  return (
    <Card id="bid-details" title="Bid Worksheet" variant="section">
      <p className="mb-4 text-sm text-cream/50">
        Edit the scope lines that appear on the customer bid. Changes here apply
        to this estimate only — Settings templates are unchanged.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <BulletTextArea
          label="Project Description"
          rows={5}
          minHeightClass="min-h-32"
          value={job.description}
          placeholder="Scope of work, rooms, special conditions…"
          onValueChange={(v) => onJobChange({ description: v })}
        />
        <BulletTextArea
          label="Additional Notes"
          rows={5}
          minHeightClass="min-h-32"
          value={job.notes}
          placeholder="Access, parking, pets, schedule notes…"
          onValueChange={(v) => onJobChange({ notes: v })}
        />
      </div>

      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold">
            Bid Lines
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={addLine}>
              + Add Line
            </Button>
            <button
              type="button"
              onClick={resetFromSettings}
              className="text-[0.6rem] uppercase tracking-[0.12em] text-cream/40 transition hover:text-gold"
            >
              Reset from settings
            </button>
          </div>
        </div>

        {lines.length === 0 ? (
          <p className="text-sm text-cream/30">
            No bid lines yet. Add a line or reset from Settings templates.
          </p>
        ) : (
          <SortableList
            className="space-y-3 rounded-[4px] border border-cream/10 p-3"
            items={lines}
            onReorder={setLines}
          >
            {lines.map((line, index) => (
              <BidLineCard
                key={line.id}
                line={line}
                index={index}
                onUpdate={updateLine}
                onDelete={deleteLine}
              />
            ))}
          </SortableList>
        )}
      </div>

      <div className="mt-4">
        <BulletTextArea
          label="Bid Terms"
          rows={6}
          minHeightClass="min-h-40"
          value={bid.terms}
          placeholder={
            defaultTerms
              ? 'Leave blank to use company terms from Settings'
              : 'Terms printed at the bottom of the bid'
          }
          onValueChange={(v) => onBidChange({ terms: v })}
        />
        {defaultTerms && !bid.terms.trim() ? (
          <p className="mt-1 text-xs text-cream/40">
            Using company default terms from Settings.
          </p>
        ) : null}
      </div>
    </Card>
  )
}
