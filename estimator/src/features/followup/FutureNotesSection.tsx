import { Card } from '../../ui/Card'
import { TextArea } from '../../ui/inputs'

interface FutureNotesSectionProps {
  value: string
  onChange: (next: string) => void
}

export function FutureNotesSection({
  value,
  onChange,
}: FutureNotesSectionProps) {
  return (
    <Card
      id="future-notes"
      title="Future notes"
      variant="section"
      description="Reminders for the next visit — preferences, site quirks, what to check."
    >
      <TextArea
        id="future-notes-text"
        rows={5}
        minHeightClass="min-h-28"
        placeholder="e.g. Customer prefers morning starts; check west wall for cupping next visit; touch up stain in hall closet"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Card>
  )
}
