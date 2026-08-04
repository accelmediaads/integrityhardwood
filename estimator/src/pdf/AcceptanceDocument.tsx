import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer'
import type { Estimate } from '../types/estimate'
import type { Settings } from '../types/settings'
import type { AcceptanceFormData } from '../services/acceptanceForm'
import {
  ACCEPTANCE_CLAUSE_SECTIONS,
  acceptanceScopeSummary,
  companyPartyText,
  customerPartyText,
  formatAcceptanceMoney,
  isClauseOmitted,
} from '../services/acceptanceForm'
import { computeTotals } from '../services/calc'
import { PdfFormattedText } from './FormattedText'

const GOLD = '#C4A265'
const DARK = '#1A1612'
const WARM = '#8B7355'

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 40,
    paddingBottom: 40,
    fontSize: 10,
    color: DARK,
    fontFamily: 'Helvetica',
  },
  title: {
    fontSize: 18,
    fontFamily: 'Times-Bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 9,
    color: WARM,
    marginBottom: 16,
  },
  section: { marginBottom: 12 },
  label: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: GOLD,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginBottom: 3,
  },
  body: { fontSize: 10, lineHeight: 1.45 },
  parties: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  party: { width: '48%' },
  partyBox: {
    borderWidth: 1,
    borderColor: '#ddd0bc',
    padding: 8,
    minHeight: 64,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  sigBlock: { width: '46%' },
  sigImage: { width: 200, height: 56, objectFit: 'contain', marginTop: 4 },
  sigLine: {
    borderBottomWidth: 1,
    borderBottomColor: DARK,
    marginTop: 40,
    marginBottom: 4,
  },
  meta: { fontSize: 9, color: WARM, marginTop: 2 },
})

function Clause({
  label,
  children,
}: {
  label: string
  children: string
}) {
  return (
    <View style={styles.section} wrap={false}>
      <Text style={styles.label}>{label}</Text>
      <PdfFormattedText text={children} />
    </View>
  )
}

interface AcceptanceDocumentProps {
  estimate: Estimate
  settings: Settings
  form: AcceptanceFormData
}

export function AcceptanceDocument({
  estimate,
  settings,
  form,
}: AcceptanceDocumentProps) {
  const totals = computeTotals(estimate)
  const scope = acceptanceScopeSummary(estimate)
  const company = settings.company
  const scopeIntro = `${scope.jobType} ${scope.squareFeet.toLocaleString('en-US')} sq ft hardwood floors at ${scope.address}.`
  const includes = (form.scopeIncludes ?? '').trim()
  const scopeBody = includes
    ? `${scopeIntro}\nIncludes:\n${includes}`
    : `${scopeIntro} Includes as described in the bid.`

  const priceParts = [
    formatAcceptanceMoney(totals.grandTotal),
    `Deposit ${formatAcceptanceMoney(form.depositAmount)}.`,
    (form.progressPayments ?? '').trim(),
  ].filter(Boolean)

  return (
    <Document>
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>Hardwood Flooring Acceptance</Text>
        <Text style={styles.subtitle}>
          {company.name || 'Contractor'} · Job agreement requiring signatures
        </Text>

        <View style={styles.parties}>
          <View style={styles.party}>
            <Text style={styles.label}>Business</Text>
            <View style={styles.partyBox}>
              <Text style={styles.body}>{companyPartyText(company)}</Text>
            </View>
          </View>
          <View style={styles.party}>
            <Text style={styles.label}>Customer</Text>
            <View style={styles.partyBox}>
              <Text style={styles.body}>{customerPartyText(estimate)}</Text>
            </View>
          </View>
        </View>

        <Clause label="Scope">{scopeBody}</Clause>

        <Clause label="Timeline">
          {`Start ${estimate.dates.startDate || '[date]'}, complete ${estimate.dates.completionDate || '[date]'}.`}
        </Clause>

        <Clause label="Price">{priceParts.join('\n')}</Clause>

        <Clause label="Payment Terms">
          {`Due within ${form.paymentDueDays} days. Late fee ${form.lateFeePercent}%.`}
        </Clause>

        {ACCEPTANCE_CLAUSE_SECTIONS.filter(
          ({ key }) => !isClauseOmitted(form, key),
        ).map(({ key, title }) => (
          <Clause key={key} label={title}>
            {form[key]}
          </Clause>
        ))}

        <View style={styles.sigRow}>
          <View style={styles.sigBlock}>
            <Text style={styles.label}>Business signature</Text>
            {form.businessSignatureDataUrl ? (
              <Image src={form.businessSignatureDataUrl} style={styles.sigImage} />
            ) : (
              <View style={styles.sigLine} />
            )}
            <Text style={styles.meta}>
              {form.businessSignerName || '—'} · Date:{' '}
              {form.businessSignedAt || '_____'}
            </Text>
          </View>
          <View style={styles.sigBlock}>
            <Text style={styles.label}>Customer signature</Text>
            {form.customerSignatureDataUrl ? (
              <Image src={form.customerSignatureDataUrl} style={styles.sigImage} />
            ) : (
              <View style={styles.sigLine} />
            )}
            <Text style={styles.meta}>
              {form.customerSignatureDataUrl || form.customerReturnedOffline
                ? `${form.customerSignerName || '—'} · Date: ${form.customerSignedAt || '_____'}`
                : 'Please sign and return (email or physical copy)'}
            </Text>
            {form.customerReturnedOffline && !form.customerSignatureDataUrl ? (
              <Text style={styles.meta}>
                Signed copy returned
                {form.customerSignedAt ? ` · ${form.customerSignedAt}` : ''}
              </Text>
            ) : null}
          </View>
        </View>
      </Page>
    </Document>
  )
}
