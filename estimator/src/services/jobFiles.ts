import type { JobFile, JobFileKind } from '../types/estimate'
import { createId } from '../utils/id'

const MAX_FILE_BYTES = 12 * 1024 * 1024

/** Convert a Blob to a data URL. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(blob)
  })
}

/** Build a JobFile from a generated PDF (or other) blob. */
export async function jobFileFromBlob(
  blob: Blob,
  opts: {
    name: string
    kind: JobFileKind
    note?: string
    mimeType?: string
  },
): Promise<JobFile> {
  if (blob.size > MAX_FILE_BYTES) {
    throw new Error(
      `File is too large (${(blob.size / (1024 * 1024)).toFixed(1)} MB). Max 12 MB.`,
    )
  }
  const dataUrl = await blobToDataUrl(blob)
  if (!dataUrl.startsWith('data:')) {
    throw new Error('Could not encode file')
  }
  return {
    id: createId('file'),
    name: opts.name,
    mimeType: opts.mimeType ?? (blob.type || 'application/pdf'),
    dataUrl,
    kind: opts.kind,
    source: 'generated',
    addedAt: Date.now(),
    note: opts.note ?? '',
  }
}

/** Trigger a browser download for a blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
