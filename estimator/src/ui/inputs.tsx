import { useEffect, useState } from 'react'
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

function formatNumberValue(value: number): string {
  return Number.isFinite(value) ? String(value) : '0'
}

const baseField =
  'w-full rounded-[4px] border border-cream/15 bg-dark/50 px-3 py-2 text-sm text-cream placeholder:text-cream/30 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/25 disabled:opacity-50'

export function Label({
  children,
  htmlFor,
}: {
  children: ReactNode
  htmlFor?: string
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.18em] text-gold"
    >
      {children}
    </label>
  )
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
}

function spellCheckForInputType(
  type: string | undefined,
  spellCheck: boolean | 'true' | 'false' | undefined,
): boolean {
  if (spellCheck === true || spellCheck === 'true') return true
  if (spellCheck === false || spellCheck === 'false') return false
  const t = type ?? 'text'
  return (
    t !== 'password' &&
    t !== 'email' &&
    t !== 'url' &&
    t !== 'tel' &&
    t !== 'number' &&
    t !== 'date' &&
    t !== 'time' &&
    t !== 'datetime-local' &&
    t !== 'month' &&
    t !== 'week' &&
    t !== 'color' &&
    t !== 'range' &&
    t !== 'file' &&
    t !== 'hidden' &&
    t !== 'checkbox' &&
    t !== 'radio'
  )
}

export function TextField({
  label,
  id,
  className,
  type,
  spellCheck,
  ...props
}: TextFieldProps) {
  return (
    <div className={className}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <input
        id={id}
        type={type}
        spellCheck={spellCheckForInputType(type, spellCheck)}
        className={baseField}
        {...props}
      />
    </div>
  )
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    )
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
      <path d="M9.9 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17.7 17.7 0 0 1-3.2 4.4" />
      <path d="M6.1 6.1C3.9 7.7 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.9-.8" />
    </svg>
  )
}

interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
}

/** Password input with a show/hide eye toggle. */
export function PasswordField({
  label,
  id,
  className,
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  return (
    <div className={className}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          className={`${baseField} pr-10`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-[3px] p-1.5 text-cream/45 transition hover:text-cream focus:outline-none focus:ring-2 focus:ring-gold/30"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <EyeIcon open={visible} />
        </button>
      </div>
    </div>
  )
}

interface NumberFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: string
  value: number
  onValueChange: (value: number) => void
  prefix?: string
  suffix?: string
}

export function NumberField({
  label,
  id,
  className,
  value,
  onValueChange,
  prefix,
  suffix,
  step = 'any',
  min,
  onFocus,
  onBlur,
  ...props
}: NumberFieldProps) {
  const [text, setText] = useState(() => formatNumberValue(value))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) {
      setText(formatNumberValue(value))
    }
  }, [value, focused])

  const parseInput = (raw: string): number => {
    if (raw === '' || raw === '-' || raw === '.') return 0
    const next = Number(raw)
    return Number.isFinite(next) ? next : 0
  }

  return (
    <div className={className}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <div className="relative">
        {prefix ? (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-cream/40">
            {prefix}
          </span>
        ) : null}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          spellCheck={false}
          className={`${baseField} ${prefix ? 'pl-7' : ''} ${suffix ? 'pr-9' : ''}`}
          value={text}
          onFocus={(e) => {
            setFocused(true)
            e.target.select()
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            const next = parseInput(text)
            onValueChange(next)
            setText(formatNumberValue(next))
            onBlur?.(e)
          }}
          onChange={(e) => {
            const raw = e.target.value
            setText(raw)
            if (raw !== '' && raw !== '-' && raw !== '.') {
              const next = Number(raw)
              if (Number.isFinite(next)) {
                onValueChange(next)
              }
            }
          }}
          {...props}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-cream/40">
            {suffix}
          </span>
        ) : null}
      </div>
    </div>
  )
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  /** Tailwind min-height utility. */
  minHeightClass?: string
}

export function TextArea({
  label,
  id,
  className,
  minHeightClass = 'min-h-28',
  rows = 4,
  spellCheck = true,
  ...props
}: TextAreaProps) {
  return (
    <div className={className}>
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <textarea
        id={id}
        rows={rows}
        spellCheck={spellCheck}
        className={`${baseField} ${minHeightClass} resize-y`}
        {...props}
      />
    </div>
  )
}
