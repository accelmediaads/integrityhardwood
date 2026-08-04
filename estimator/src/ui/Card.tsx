import type { ReactNode } from 'react'
import { useUiStore } from '../store/useUiStore'

export type CardVariant = 'settings' | 'section'
export type CardLayout = 'default' | 'split'

interface CardProps {
  /** Stable id for persisting collapse state. Defaults to a slug of the title. */
  id?: string
  title: string
  description?: string
  children: ReactNode
  action?: ReactNode
  variant?: CardVariant
  layout?: CardLayout
  /** Shown beside the title when collapsed (typically section cards). */
  collapsedSummary?: ReactNode
  defaultCollapsed?: boolean
  className?: string
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function Chevron({ collapsed }: { collapsed: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 text-cream/50 transition-transform group-hover:text-gold ${
        collapsed ? '' : 'rotate-90'
      }`}
      aria-hidden
    >
      ▶
    </span>
  )
}

export function Card({
  id: idProp,
  title,
  description,
  children,
  action,
  variant = 'settings',
  layout = 'default',
  collapsedSummary,
  defaultCollapsed = false,
  className = '',
}: CardProps) {
  const cardId = idProp ?? slugify(title)
  const stored = useUiStore((s) => s.collapsedCards[cardId])
  const setCardCollapsed = useUiStore((s) => s.setCardCollapsed)
  const collapsed = stored ?? defaultCollapsed

  const toggle = () => setCardCollapsed(cardId, !collapsed)

  const titleClass =
    variant === 'settings'
      ? 'font-display text-lg font-bold text-cream'
      : 'text-[0.65rem] font-medium uppercase tracking-[0.2em] text-gold'

  const descriptionClass =
    variant === 'settings'
      ? 'mt-0.5 text-sm text-cream/50'
      : 'mt-0.5 text-xs text-cream/40'

  const headerButton = (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!collapsed}
      className={`group flex min-w-0 flex-1 items-start gap-2 text-left ${
        variant === 'section' && layout === 'default' && !collapsed
          ? 'mb-4 items-center'
          : variant === 'section' && layout === 'default'
            ? 'items-center'
            : ''
      }`}
    >
      <Chevron collapsed={collapsed} />
      <div className="min-w-0">
        <h2 className={titleClass}>{title}</h2>
        {description && !collapsed ? (
          <p className={descriptionClass}>{description}</p>
        ) : null}
      </div>
      {collapsed && collapsedSummary ? (
        <span className="ml-1 shrink-0 text-[0.6rem] normal-case tracking-normal text-cream/40">
          {collapsedSummary}
        </span>
      ) : null}
    </button>
  )

  if (layout === 'split') {
    return (
      <section
        className={`rounded-[4px] border border-cream/10 bg-deep ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/10 px-5 py-4">
          {headerButton}
          {action ? (
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              {action}
            </div>
          ) : null}
        </div>
        {!collapsed ? <div>{children}</div> : null}
      </section>
    )
  }

  const padding = variant === 'settings' ? 'p-6' : 'p-5'

  return (
    <section
      className={`rounded-[4px] border border-cream/10 bg-deep ${padding} ${className}`}
    >
      <div
        className={`flex items-start justify-between gap-4 ${
          collapsed ? '' : variant === 'settings' ? 'mb-5' : ''
        }`}
      >
        {headerButton}
        {action ? (
          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
            {action}
          </div>
        ) : null}
      </div>
      {!collapsed ? children : null}
    </section>
  )
}
