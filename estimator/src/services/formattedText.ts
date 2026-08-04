/** A paragraph or bullet line parsed from freeform acceptance wording. */
export type FormattedTextBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'bullet'; text: string }

const BULLET_PREFIX = /^(?:[-*•·]|\u2022)\s+/

/** True when a single line already starts with a bullet marker. */
export function lineHasBullet(line: string): boolean {
  return BULLET_PREFIX.test(line)
}

/** Strip a leading bullet marker from a line. */
export function stripBulletPrefix(line: string): string {
  return line.replace(BULLET_PREFIX, '')
}

/** Ensure a line starts with `- ` (canonical editor marker). */
export function ensureBulletPrefix(line: string): string {
  const trimmed = line.replace(/^\s+/, '')
  if (!trimmed) return '- '
  if (lineHasBullet(trimmed)) return `- ${stripBulletPrefix(trimmed)}`
  return `- ${trimmed}`
}

/**
 * Parse freeform text into paragraphs and bullets.
 * Bullet lines: leading `- `, `* `, `• `, or `· `.
 * Blank lines separate paragraphs; consecutive non-bullet lines join.
 */
export function parseFormattedText(raw: string): FormattedTextBlock[] {
  const lines = (raw ?? '').replace(/\r\n/g, '\n').split('\n')
  const blocks: FormattedTextBlock[] = []
  let paragraph: string[] = []

  const flushParagraph = () => {
    const text = paragraph.join(' ').replace(/\s+/g, ' ').trim()
    if (text) blocks.push({ type: 'paragraph', text })
    paragraph = []
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) {
      flushParagraph()
      continue
    }
    if (lineHasBullet(trimmed)) {
      flushParagraph()
      const text = stripBulletPrefix(trimmed).trim()
      if (text) blocks.push({ type: 'bullet', text })
      continue
    }
    paragraph.push(trimmed)
  }
  flushParagraph()
  return blocks
}

/**
 * Toggle bullet markers on the lines covered by a textarea selection.
 * Returns the next value and caret range to restore.
 */
export function toggleBulletLines(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string; selectionStart: number; selectionEnd: number } {
  const text = value ?? ''
  const start = Math.max(0, Math.min(selectionStart, text.length))
  const end = Math.max(start, Math.min(selectionEnd, text.length))

  // Expand to full lines.
  let lineStart = text.lastIndexOf('\n', start - 1) + 1
  let lineEnd = text.indexOf('\n', end)
  if (lineEnd === -1) lineEnd = text.length

  const before = text.slice(0, lineStart)
  const after = text.slice(lineEnd)
  const segment = text.slice(lineStart, lineEnd)
  const lines = segment.length === 0 ? [''] : segment.split('\n')
  const allBulleted = lines.every((line) => lineHasBullet(line.trimStart()))

  const nextLines = allBulleted
    ? lines.map((line) => {
        const lead = line.match(/^\s*/)?.[0] ?? ''
        return lead + stripBulletPrefix(line.trimStart())
      })
    : lines.map((line) => {
        const lead = line.match(/^\s*/)?.[0] ?? ''
        return lead + ensureBulletPrefix(line.trimStart())
      })

  const nextSegment = nextLines.join('\n')
  const nextValue = before + nextSegment + after
  return {
    value: nextValue,
    selectionStart: before.length,
    selectionEnd: before.length + nextSegment.length,
  }
}

/**
 * When Enter is pressed on a bullet line, continue the list on the next line.
 * Returns null if the key should use default textarea behavior.
 */
export function continueBulletOnEnter(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string; selectionStart: number; selectionEnd: number } | null {
  if (selectionStart !== selectionEnd) return null
  const text = value ?? ''
  const caret = selectionStart
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1
  const lineEnd = text.indexOf('\n', caret)
  const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd)
  if (!lineHasBullet(line.trimStart())) return null

  const content = stripBulletPrefix(line.trimStart())
  // Empty bullet line → exit the list (remove the marker) instead of continuing.
  if (!content.trim() && caret >= lineStart + line.trimStart().length) {
    const lead = line.match(/^\s*/)?.[0] ?? ''
    const nextValue =
      text.slice(0, lineStart) + lead + text.slice(lineEnd === -1 ? text.length : lineEnd)
    const nextCaret = lineStart + lead.length
    return {
      value: nextValue,
      selectionStart: nextCaret,
      selectionEnd: nextCaret,
    }
  }

  const insert = '\n- '
  const nextValue = text.slice(0, caret) + insert + text.slice(caret)
  const nextCaret = caret + insert.length
  return {
    value: nextValue,
    selectionStart: nextCaret,
    selectionEnd: nextCaret,
  }
}
