import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { pdf } from '@react-pdf/renderer'
import type { JobFile, JobFileKind } from '../../types/estimate'
import { JOB_FILE_KINDS } from '../../types/estimate'
import { useEstimatesStore } from '../../store/useEstimatesStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { BidDocument } from '../../pdf/BidDocument'
import { jobFileFromBlob } from '../../services/jobFiles'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { createId } from '../../utils/id'
import { formatDate, slugify } from '../../utils/date'

const MAX_FILE_BYTES = 12 * 1024 * 1024

const ACCEPT =
  'image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv'

interface JobFilesSectionProps {
  estimateId: string
  files: JobFile[]
  onAdd: (file: JobFile) => void
  onRemove: (fileId: string) => void
  onUpdate: (fileId: string, patch: Partial<JobFile>) => void
}

function kindLabel(kind: JobFileKind): string {
  return JOB_FILE_KINDS.find((k) => k.kind === kind)?.label ?? kind
}

function isImageMime(mime: string): boolean {
  return mime.startsWith('image/')
}

function isPdfMime(mime: string, name: string): boolean {
  return mime === 'application/pdf' || /\.pdf$/i.test(name)
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function guessMime(file: File): string {
  if (file.type) return file.type
  if (/\.pdf$/i.test(file.name)) return 'application/pdf'
  if (/\.(jpe?g)$/i.test(file.name)) return 'image/jpeg'
  if (/\.png$/i.test(file.name)) return 'image/png'
  if (/\.webp$/i.test(file.name)) return 'image/webp'
  if (/\.gif$/i.test(file.name)) return 'image/gif'
  return 'application/octet-stream'
}

function readJobFile(
  file: File,
  kind: JobFileKind,
): Promise<JobFile | null> {
  if (file.size > MAX_FILE_BYTES) {
    window.alert(
      `${file.name} is too large (${formatBytes(file.size)}). Max ${formatBytes(MAX_FILE_BYTES)}.`,
    )
    return Promise.resolve(null)
  }

  const mimeType = guessMime(file)
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '')
      if (!dataUrl.startsWith('data:')) {
        resolve(null)
        return
      }
      resolve({
        id: createId('file'),
        name: file.name,
        mimeType,
        dataUrl,
        kind,
        source: 'upload',
        addedAt: Date.now(),
        note: '',
      })
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

type FilterKind = JobFileKind | 'all' | 'generated'

export function JobFilesSection({
  estimateId,
  files,
  onAdd,
  onRemove,
  onUpdate,
}: JobFilesSectionProps) {
  const navigate = useNavigate()
  const estimate = useEstimatesStore((s) =>
    s.estimates.find((e) => e.id === estimateId),
  )
  const settings = useSettingsStore((s) => s.settings)
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploadKind, setUploadKind] = useState<JobFileKind>('photo')
  const [filter, setFilter] = useState<FilterKind>('all')
  const [generatingBid, setGeneratingBid] = useState(false)
  const [genMsg, setGenMsg] = useState('')

  const generatedCount = useMemo(
    () => files.filter((f) => f.source === 'generated').length,
    [files],
  )

  const filtered = useMemo(() => {
    let list = files
    if (filter === 'generated') {
      list = files.filter((f) => f.source === 'generated')
    } else if (filter !== 'all') {
      list = files.filter((f) => f.kind === filter)
    }
    return [...list].sort((a, b) => b.addedAt - a.addedAt)
  }, [files, filter])

  const counts = useMemo(() => {
    const map: Record<JobFileKind, number> = {
      photo: 0,
      bid: 0,
      acceptance: 0,
      other: 0,
    }
    for (const f of files) map[f.kind] += 1
    return map
  }, [files])

  const onFilesSelected = async (list: FileList | null) => {
    if (!list?.length) return
    for (const file of Array.from(list)) {
      const next = await readJobFile(file, uploadKind)
      if (next) onAdd(next)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  const generateBidPdf = async () => {
    if (!estimate) return
    setGeneratingBid(true)
    setGenMsg('')
    try {
      const blob = await pdf(
        <BidDocument
          estimate={estimate}
          company={settings.company}
          bidTerms={settings.bidTerms}
          settings={settings}
        />,
      ).toBlob()
      const name = `bid-${slugify(estimate.customer.name)}-${estimate.dates.estimateDate || 'draft'}.pdf`
      const file = await jobFileFromBlob(blob, {
        name,
        kind: 'bid',
        note: 'Generated bid PDF',
      })
      onAdd(file)
      setGenMsg('Bid PDF saved')
      setFilter('bid')
    } catch (e) {
      setGenMsg(e instanceof Error ? e.message : 'Could not generate bid PDF')
    } finally {
      setGeneratingBid(false)
    }
  }

  const selectClass =
    'rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream outline-none focus:border-gold focus:ring-2 focus:ring-gold/25'

  return (
    <Card
      id="job-files"
      title="Files"
      variant="section"
      layout="split"
      description="Bids, photos, acceptance documents, and other job files. Stored locally with the estimate."
      collapsedSummary={
        files.length > 0
          ? `${files.length} file${files.length === 1 ? '' : 's'}`
          : undefined
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={uploadKind}
            onChange={(e) => setUploadKind(e.target.value as JobFileKind)}
            className={selectClass}
            title="File category"
          >
            {JOB_FILE_KINDS.map(({ kind, label }) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => void onFilesSelected(e.target.files)}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => inputRef.current?.click()}
          >
            Upload
          </Button>
        </div>
      }
    >
      <div className="mb-4 rounded-[4px] border border-cream/10 bg-dark/25 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-cream/45">
            Generated documents
          </p>
          {genMsg ? (
            <span className="text-xs text-cream/50">{genMsg}</span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={generatingBid || !estimate}
            onClick={() => void generateBidPdf()}
          >
            {generatingBid ? 'Generating…' : 'Save bid PDF'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimateId}/bid`)}
          >
            Open bid preview
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimateId}/acceptance/preview`)}
          >
            View acceptance
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate(`/estimate/${estimateId}/acceptance`)}
          >
            Edit acceptance
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate(`/estimate/${estimateId}/materials`)}
          >
            Materials pull
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        <FilterChip
          active={filter === 'all'}
          label={`All (${files.length})`}
          onClick={() => setFilter('all')}
        />
        <FilterChip
          active={filter === 'generated'}
          label={`Generated (${generatedCount})`}
          onClick={() => setFilter('generated')}
        />
        {JOB_FILE_KINDS.map(({ kind, label }) => (
          <FilterChip
            key={kind}
            active={filter === kind}
            label={`${label} (${counts[kind]})`}
            onClick={() => setFilter(kind)}
          />
        ))}
      </div>

      {filtered.length === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-[4px] border border-dashed border-cream/15 bg-dark/30 px-6 py-10 text-center transition-colors hover:border-gold/40 hover:bg-dark/50"
        >
          <span className="font-display text-lg text-cream/50">
            No files yet
          </span>
          <span className="text-sm text-cream/40">
            Generate a bid PDF above, complete acceptance, or upload files · max{' '}
            {formatBytes(MAX_FILE_BYTES)} each
          </span>
        </button>
      ) : (
        <ul className="space-y-2">
          {filtered.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              onRemove={() => onRemove(file.id)}
              onUpdate={(patch) => onUpdate(file.id, patch)}
            />
          ))}
        </ul>
      )}
    </Card>
  )
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-wide transition ${
        active
          ? 'bg-gold/20 text-gold'
          : 'bg-cream/5 text-cream/50 hover:bg-cream/10 hover:text-cream/70'
      }`}
    >
      {label}
    </button>
  )
}

function FileRow({
  file,
  onRemove,
  onUpdate,
}: {
  file: JobFile
  onRemove: () => void
  onUpdate: (patch: Partial<JobFile>) => void
}) {
  const image = isImageMime(file.mimeType)
  const pdfDoc = isPdfMime(file.mimeType, file.name)
  const added = new Date(file.addedAt)
  const addedLabel = Number.isNaN(added.getTime())
    ? ''
    : formatDate(added.toISOString().slice(0, 10))
  const generated = file.source === 'generated'

  return (
    <li className="flex flex-col gap-3 rounded-[4px] border border-cream/10 bg-dark/30 p-3 sm:flex-row sm:items-start">
      {image ? (
        <a
          href={file.dataUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0"
        >
          <img
            src={file.dataUrl}
            alt={file.name}
            className="h-20 w-28 rounded-[3px] border border-cream/10 object-cover"
          />
        </a>
      ) : (
        <div className="flex h-20 w-28 shrink-0 flex-col items-center justify-center rounded-[3px] border border-cream/10 bg-deep text-center">
          <span className="text-[0.65rem] font-semibold uppercase tracking-wide text-gold">
            {pdfDoc ? 'PDF' : 'FILE'}
          </span>
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <a
              href={file.dataUrl}
              download={file.name}
              className="break-all font-medium text-cream transition hover:text-gold"
            >
              {file.name}
            </a>
            <p className="mt-0.5 text-[0.65rem] text-cream/40">
              {kindLabel(file.kind)}
              {generated ? ' · generated' : ''}
              {addedLabel ? ` · added ${addedLabel}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <a
              href={file.dataUrl}
              download={file.name}
              className="rounded-[4px] px-2.5 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-cream/60 transition hover:bg-cream/5 hover:text-cream"
            >
              Download
            </a>
            <button
              type="button"
              onClick={onRemove}
              className="rounded-[4px] px-2.5 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-red-400/70 transition hover:bg-red-500/10 hover:text-red-300"
            >
              Remove
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={file.kind}
            onChange={(e) =>
              onUpdate({ kind: e.target.value as JobFileKind })
            }
            className="rounded-[4px] border border-cream/15 bg-dark/50 px-2 py-1.5 text-xs text-cream outline-none focus:border-gold"
            title="Category"
          >
            {JOB_FILE_KINDS.map(({ kind, label }) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={file.note ?? ''}
            placeholder="Note (optional)"
            onChange={(e) => onUpdate({ note: e.target.value })}
            className="min-w-[12rem] flex-1 rounded-[4px] border border-cream/15 bg-dark/50 px-2 py-1.5 text-xs text-cream placeholder:text-cream/30 outline-none focus:border-gold"
          />
        </div>
      </div>
    </li>
  )
}
