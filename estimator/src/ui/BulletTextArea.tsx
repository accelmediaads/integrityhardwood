import { useRef } from 'react'
import type { TextareaHTMLAttributes } from 'react'
import {
  continueBulletOnEnter,
  toggleBulletLines,
} from '../services/formattedText'

interface BulletTextAreaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  label?: string
  value: string
  onValueChange: (value: string) => void
  /** Tailwind min-height utility. */
  minHeightClass?: string
  hint?: string
}

const baseField =
  'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream placeholder:text-cream/30 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25 disabled:opacity-50'

/**
 * Text area with a bullet toggle and Enter-to-continue-list behavior.
 * Lines starting with `- `, `* `, or `• ` render as bullets on the PDF.
 */
export function BulletTextArea({
  label,
  id,
  className,
  minHeightClass = 'min-h-28',
  rows = 4,
  value,
  onValueChange,
  hint = 'Use • Bullet or start a line with - for list items',
  onKeyDown,
  spellCheck = true,
  ...props
}: BulletTextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const applyEdit = (next: {
    value: string
    selectionStart: number
    selectionEnd: number
  }) => {
    onValueChange(next.value)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(next.selectionStart, next.selectionEnd)
    })
  }

  const onBulletClick = () => {
    const el = ref.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    applyEdit(toggleBulletLines(value, start, end))
  }

  return (
    <div className={className}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        {label ? (
          <label
            htmlFor={id}
            className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold"
          >
            {label}
          </label>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onBulletClick}
          className="rounded px-2 py-0.5 text-[0.65rem] uppercase tracking-[0.1em] text-cream/45 transition hover:bg-cream/5 hover:text-gold"
          title="Toggle bullets on the selected lines"
        >
          • Bullet
        </button>
      </div>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        value={value}
        spellCheck={spellCheck}
        className={`${baseField} ${minHeightClass} resize-y`}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (e.defaultPrevented) return
          if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
            const el = e.currentTarget
            const next = continueBulletOnEnter(
              value,
              el.selectionStart,
              el.selectionEnd,
            )
            if (next) {
              e.preventDefault()
              applyEdit(next)
            }
          }
        }}
        {...props}
      />
      {hint ? <p className="mt-1 text-xs text-cream/35">{hint}</p> : null}
    </div>
  )
}
