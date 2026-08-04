import { StyleSheet, Text, View } from '@react-pdf/renderer'
import { parseFormattedText } from '../services/formattedText'

const styles = StyleSheet.create({
  body: { fontSize: 10, lineHeight: 1.45, marginBottom: 2 },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 2,
    paddingLeft: 4,
  },
  bulletMark: {
    width: 12,
    fontSize: 10,
    lineHeight: 1.45,
  },
  bulletText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 1.45,
  },
})

interface PdfFormattedTextProps {
  text: string
  /** Override body / bullet text color (e.g. warm secondary copy). */
  color?: string
  emptyFallback?: string
}

/** Renders paragraphs and `-` / `•` bullet lines for @react-pdf. */
export function PdfFormattedText({
  text,
  color,
  emptyFallback = '—',
}: PdfFormattedTextProps) {
  const withColor = <T extends object>(base: T) =>
    color ? [base, { color }] : base
  const blocks = parseFormattedText(text)
  if (blocks.length === 0) {
    return <Text style={withColor(styles.body)}>{emptyFallback}</Text>
  }
  return (
    <View>
      {blocks.map((block, index) =>
        block.type === 'bullet' ? (
          <View key={index} style={styles.bulletRow} wrap={false}>
            <Text style={withColor(styles.bulletMark)}>•</Text>
            <Text style={withColor(styles.bulletText)}>{block.text}</Text>
          </View>
        ) : (
          <Text key={index} style={withColor(styles.body)}>
            {block.text}
          </Text>
        ),
      )}
    </View>
  )
}
