import { parseFormattedText } from '../services/formattedText'

interface FormattedRichTextProps {
  text: string
  className?: string
  /** Class for bullet rows (mark + text). */
  bulletClassName?: string
}

/** DOM renderer for paragraphs and `-` / `•` bullet lines (bid preview, etc.). */
export function FormattedRichText({
  text,
  className = '',
  bulletClassName = '',
}: FormattedRichTextProps) {
  const blocks = parseFormattedText(text)
  if (blocks.length === 0) return null

  return (
    <div className={className}>
      {blocks.map((block, index) =>
        block.type === 'bullet' ? (
          <div
            key={index}
            className={`flex gap-1.5 ${bulletClassName || 'leading-relaxed'}`}
          >
            <span className="shrink-0" aria-hidden>
              •
            </span>
            <span>{block.text}</span>
          </div>
        ) : (
          <p key={index} className={index > 0 ? 'mt-1.5' : undefined}>
            {block.text}
          </p>
        ),
      )}
    </div>
  )
}
