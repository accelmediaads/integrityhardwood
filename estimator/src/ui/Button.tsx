import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary:
    'bg-gold text-brand-dark hover:bg-gold-soft focus:ring-gold/40 shadow-[0_4px_18px_rgba(196,162,101,0.25)] uppercase tracking-[0.12em]',
  secondary:
    'bg-transparent text-cream border border-cream/25 hover:border-gold/60 hover:bg-cream/5 focus:ring-gold/30',
  ghost: 'bg-transparent text-cream/70 hover:text-cream hover:bg-cream/5 focus:ring-gold/30',
  danger: 'bg-red-800/90 text-cream hover:bg-red-700 focus:ring-red-400/40',
}

const sizes: Record<Size, string> = {
  md: 'px-4 py-2 text-xs',
  lg: 'min-h-11 px-5 py-3 text-sm',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-[4px] font-semibold transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  )
}
