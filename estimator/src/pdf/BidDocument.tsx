import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer'
import type { Estimate } from '../types/estimate'
import type { CompanyProfile, Settings } from '../types/settings'
import { computeTotals, formatMoney } from '../services/calc'
import {
  bidDescriptionForAspect,
  bidLinesOutsideAspects,
  resolveBidLines,
  resolveBidTerms,
} from '../services/bidLines'
import {
  hasFloorOptionCompare,
  resolveFloorOptionTotals,
} from '../services/floorOptions'
import {
  hasFinishOptionCompare,
  resolveBidFinishOptions,
} from '../services/finishOptions'
import { resolveAspectTotals, resolveScenarioTotals } from '../services/jobAspects'
import { PdfFormattedText } from './FormattedText'

/* Integrity Hardwood brand palette */
const GOLD = '#C4A265'
const DARK = '#1A1612'
const CREAM = '#F5F0E8'
const WARM = '#8B7355'
const STRIPE = '#efe7d8'

/* Times echoes the site's Playfair Display serif; Helvetica for body copy. */
const DISPLAY = 'Times-Bold'
const BODY = 'Helvetica'
const BODY_BOLD = 'Helvetica-Bold'

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingHorizontal: 40,
    paddingBottom: 56,
    fontSize: 10,
    color: DARK,
    fontFamily: BODY,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    borderBottomColor: GOLD,
    paddingBottom: 12,
    marginBottom: 16,
  },
  logo: { width: 56, height: 56, objectFit: 'contain', marginRight: 12 },
  companyName: { fontSize: 20, fontFamily: DISPLAY, color: DARK },
  companyLine: { fontSize: 9, color: WARM, marginTop: 2 },
  bidTitle: { fontSize: 26, fontFamily: DISPLAY, color: DARK, letterSpacing: 1 },
  bidMeta: { fontSize: 9, color: WARM, marginTop: 2, textAlign: 'right' },
  columns: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  blockLabel: {
    fontSize: 8,
    fontFamily: BODY_BOLD,
    color: GOLD,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  block: { width: '48%' },
  strong: { fontFamily: BODY_BOLD },
  row: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 8 },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: DARK,
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  tableHeadText: {
    color: CREAM,
    fontFamily: BODY_BOLD,
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  rowStripe: { backgroundColor: STRIPE },
  descCol: { flex: 1 },
  amtCol: { width: 90, textAlign: 'right' },
  totals: { marginTop: 12, alignSelf: 'flex-end', width: 240 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  grandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 2,
    borderTopColor: GOLD,
  },
  grandText: { fontSize: 15, fontFamily: DISPLAY, color: DARK },
  terms: {
    marginTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#e4dccc',
    paddingTop: 10,
  },
  termsText: { fontSize: 8, color: WARM, lineHeight: 1.5 },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    textAlign: 'center',
    fontSize: 8,
    color: WARM,
    letterSpacing: 0.5,
  },
})

function companyAddress(company: CompanyProfile): string {
  const cityLine = [company.city, company.state].filter(Boolean).join(', ')
  return [company.address, [cityLine, company.zip].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' | ')
}

function formatDate(iso: string): string {
  if (!iso) return '--'
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US')
}

export interface BidDocumentProps {
  estimate: Estimate
  company: CompanyProfile
  bidTerms: string
  settings: Settings
}

export function BidDocument({
  estimate,
  company,
  bidTerms,
  settings,
}: BidDocumentProps) {
  const totals = computeTotals(estimate, settings)
  const { customer, dates, job } = estimate
  const lines = resolveBidLines(estimate)
  const terms = resolveBidTerms(estimate, bidTerms)
  const compareReady = hasFloorOptionCompare(estimate)
  const floorOptionTotals = compareReady
    ? resolveFloorOptionTotals(estimate, settings)
    : []
  const finishCompareReady = hasFinishOptionCompare(estimate)
  const bidFinishOptions = finishCompareReady
    ? resolveBidFinishOptions(estimate, settings)
    : []
  const aspectPackages = resolveAspectTotals(estimate, settings)
  const scenarios = resolveScenarioTotals(estimate)
  // Aspect packages (room job types) take priority over Install/Refinish scenarios.
  const showAspectPricing =
    !compareReady && aspectPackages.showAspectPricing
  const showScenarioPricing =
    !compareReady &&
    !showAspectPricing &&
    scenarios.showScenarioPricing
  const extraBidLines = showAspectPricing
    ? bidLinesOutsideAspects(lines, aspectPackages.aspects, estimate)
    : lines

  const cityLine = [customer.city, customer.state].filter(Boolean).join(', ')
  const displaySqFt =
    estimate.areas.length > 0 ? totals.areaSquareFeet : job.squareFeet

  return (
    <Document
      title={`Bid - ${customer.name || 'Estimate'}`}
      author={company.name}
    >
      <Page size="LETTER" style={styles.page}>
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            {company.logo ? <Image src={company.logo} style={styles.logo} /> : null}
            <View>
              <Text style={styles.companyName}>
                {company.name || 'Your Company'}
              </Text>
              {companyAddress(company) ? (
                <Text style={styles.companyLine}>{companyAddress(company)}</Text>
              ) : null}
              {company.phone ? (
                <Text style={styles.companyLine}>{company.phone}</Text>
              ) : null}
              {company.email ? (
                <Text style={styles.companyLine}>{company.email}</Text>
              ) : null}
              {company.license ? (
                <Text style={styles.companyLine}>Lic# {company.license}</Text>
              ) : null}
            </View>
          </View>
          <View>
            <Text style={styles.bidTitle}>ESTIMATE</Text>
            <Text style={styles.bidMeta}>
              Date: {formatDate(dates.estimateDate)}
            </Text>
            {dates.startDate ? (
              <Text style={styles.bidMeta}>
                Start: {formatDate(dates.startDate)}
              </Text>
            ) : null}
            {dates.completionDate ? (
              <Text style={styles.bidMeta}>
                Est. Completion: {formatDate(dates.completionDate)}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.columns}>
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Prepared For</Text>
            <Text style={styles.strong}>{customer.name || '--'}</Text>
            {customer.address ? <Text>{customer.address}</Text> : null}
            {cityLine || customer.zip ? (
              <Text>{[cityLine, customer.zip].filter(Boolean).join(' ')}</Text>
            ) : null}
            {customer.phone ? <Text>{customer.phone}</Text> : null}
            {customer.email ? <Text>{customer.email}</Text> : null}
          </View>
          <View style={styles.block}>
            <Text style={styles.blockLabel}>Project</Text>
            {job.jobType ? (
              <Text style={styles.strong}>{job.jobType}</Text>
            ) : null}
            {displaySqFt > 0 ? (
              <Text>{displaySqFt.toLocaleString('en-US')} sq ft</Text>
            ) : null}
            {compareReady ? (
              <Text style={{ color: WARM }}>Floor options below</Text>
            ) : job.floorType ? (
              <Text>{job.floorType}</Text>
            ) : null}
            {job.description ? (
              <View style={{ marginTop: 4 }}>
                <PdfFormattedText text={job.description} />
              </View>
            ) : null}
            {job.notes ? (
              <View style={{ marginTop: 4 }}>
                <PdfFormattedText text={job.notes} color={WARM} />
              </View>
            ) : null}
          </View>
        </View>

        {!showAspectPricing ? (
          <>
            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.descCol]}>
                Description
              </Text>
            </View>
            {lines.map((line, index) => (
              <View
                key={line.id}
                style={
                  index % 2 === 1 ? [styles.row, styles.rowStripe] : styles.row
                }
              >
                <View style={styles.descCol}>
                  <Text style={{ fontFamily: 'Helvetica-Bold' }}>
                    {line.title}
                  </Text>
                  {line.description ? (
                    <View style={{ marginTop: 2 }}>
                      <PdfFormattedText text={line.description} color={WARM} />
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </>
        ) : null}

        {compareReady ? (
          <View style={{ marginTop: 16 }}>
            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.descCol]}>
                Floor type
              </Text>
              <Text style={[styles.tableHeadText, styles.amtCol]}>Total</Text>
            </View>
            {floorOptionTotals.map((opt, index) => (
              <View
                key={opt.id}
                style={
                  index % 2 === 1 ? [styles.row, styles.rowStripe] : styles.row
                }
              >
                <Text style={[styles.descCol, { fontFamily: BODY_BOLD }]}>
                  {opt.label}
                </Text>
                <Text style={[styles.amtCol, { fontFamily: BODY_BOLD }]}>
                  {formatMoney(opt.grandTotal)}
                </Text>
              </View>
            ))}
          </View>
        ) : showScenarioPricing ? (
          <View style={{ marginTop: 16 }}>
            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.descCol]}>Option</Text>
              <Text style={[styles.tableHeadText, styles.amtCol]}>Amount</Text>
            </View>
            {scenarios.scenarios.map((row, index) => (
              <View
                key={row.id}
                style={
                  index % 2 === 1 ? [styles.row, styles.rowStripe] : styles.row
                }
              >
                <View style={styles.descCol}>
                  <Text style={{ fontFamily: BODY_BOLD }}>{row.label}</Text>
                  {row.includes.length > 0 ? (
                    <View style={{ marginTop: 2 }}>
                      {row.includes.map((item, i) => (
                        <Text
                          key={`${row.id}-${i}`}
                          style={{ color: WARM, marginTop: 1 }}
                        >
                          • {item}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.amtCol, { fontFamily: BODY_BOLD }]}>
                  {formatMoney(row.amount)}
                </Text>
              </View>
            ))}
            <Text style={{ marginTop: 8, fontSize: 9, color: WARM }}>
              Shared sand & finish work is sized from the rooms in each option —
              the combined price does not double-count it.
            </Text>
          </View>
        ) : showAspectPricing ? (
          <View style={{ marginTop: 16 }}>
            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.descCol]}>
                Description
              </Text>
              <Text style={[styles.tableHeadText, styles.amtCol]}>Amount</Text>
            </View>
            {(() => {
              const pricedGroups = aspectPackages.groups
              const showGroupHeaders = pricedGroups.some((g) => g.id != null)
              let rowIndex = 0
              const aspectViews = pricedGroups.flatMap((group) => {
                const header =
                  showGroupHeaders && group.label
                    ? [
                        <View
                          key={`grp-${group.id ?? 'other'}`}
                          style={[styles.row, { backgroundColor: DARK }]}
                        >
                          <Text
                            style={[
                              styles.descCol,
                              {
                                fontFamily: BODY_BOLD,
                                fontSize: 9,
                                letterSpacing: 1.2,
                                color: CREAM,
                              },
                            ]}
                          >
                            {group.label.toUpperCase()}
                          </Text>
                          <Text style={styles.amtCol} />
                        </View>,
                      ]
                    : []
                const rows = group.aspects.map((aspect) => {
                  const index = rowIndex++
                  const desc = bidDescriptionForAspect(aspect, lines, estimate)
                  const sqFtLabel =
                    aspect.squareFeet != null && aspect.squareFeet > 0
                      ? ` · ${aspect.squareFeet.toLocaleString('en-US')} sq ft`
                      : ''
                  return (
                    <View
                      key={aspect.id}
                      style={
                        index % 2 === 1
                          ? [styles.row, styles.rowStripe]
                          : styles.row
                      }
                    >
                      <View style={styles.descCol}>
                        <Text style={{ fontFamily: BODY_BOLD }}>
                          {aspect.label}
                          {sqFtLabel}
                          {aspect.optional
                            ? aspect.included
                              ? ' (optional · in default)'
                              : ' (optional · add-on)'
                            : ''}
                        </Text>
                        {desc.richText ? (
                          <View style={{ marginTop: 2 }}>
                            <PdfFormattedText
                              text={desc.richText}
                              color={WARM}
                            />
                          </View>
                        ) : desc.bullets.length > 0 ? (
                          <View style={{ marginTop: 2 }}>
                            {desc.bullets.map((item, i) => (
                              <Text
                                key={`${aspect.id}-${i}`}
                                style={{ color: WARM, marginTop: 1 }}
                              >
                                • {item}
                              </Text>
                            ))}
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.amtCol, { fontFamily: BODY_BOLD }]}>
                        {formatMoney(aspect.amount)}
                      </Text>
                    </View>
                  )
                })
                return [...header, ...rows]
              })
              const extras = extraBidLines.map((line) => {
                const index = rowIndex++
                return (
                  <View
                    key={line.id}
                    style={
                      index % 2 === 1
                        ? [styles.row, styles.rowStripe]
                        : styles.row
                    }
                  >
                    <View style={styles.descCol}>
                      <Text style={{ fontFamily: BODY_BOLD }}>{line.title}</Text>
                      {line.description ? (
                        <View style={{ marginTop: 2 }}>
                          <PdfFormattedText
                            text={line.description}
                            color={WARM}
                          />
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.amtCol} />
                  </View>
                )
              })
              return [...aspectViews, ...extras]
            })()}
            <View style={styles.totals}>
              {aspectPackages.defaultPackageTotal !==
              aspectPackages.fullScopeTotal ? (
                <View style={styles.totalRow}>
                  <Text style={{ color: WARM }}>Default package</Text>
                  <Text>
                    {formatMoney(aspectPackages.defaultPackageTotal)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.grandRow}>
                <Text style={styles.grandText}>TOTAL (full scope)</Text>
                <Text style={styles.grandText}>
                  {formatMoney(aspectPackages.fullScopeTotal)}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.totals}>
            <View style={styles.totalRow}>
              <Text>Subtotal</Text>
              <Text>{formatMoney(totals.subtotal)}</Text>
            </View>
            {totals.minimumAdjustment > 0 ? (
              <View style={styles.totalRow}>
                <Text>Minimum Charge Adj.</Text>
                <Text>{formatMoney(totals.minimumAdjustment)}</Text>
              </View>
            ) : null}
            <View style={styles.grandRow}>
              <Text style={styles.grandText}>TOTAL</Text>
              <Text style={styles.grandText}>
                {formatMoney(totals.grandTotal)}
              </Text>
            </View>
          </View>
        )}

        {finishCompareReady && bidFinishOptions.length > 0 ? (
          <View style={{ marginTop: 16 }}>
            <View style={styles.tableHead}>
              <Text style={[styles.tableHeadText, styles.descCol]}>
                Finish option
              </Text>
              <Text style={[styles.tableHeadText, styles.amtCol]}>
                Added price
              </Text>
            </View>
            {bidFinishOptions.map((opt, index) => (
              <View
                key={opt.materialId}
                style={
                  index % 2 === 1 ? [styles.row, styles.rowStripe] : styles.row
                }
              >
                <Text style={[styles.descCol, { fontFamily: BODY_BOLD }]}>
                  {opt.name}
                </Text>
                <Text style={[styles.amtCol, { fontFamily: BODY_BOLD }]}>
                  {formatMoney(opt.addedPrice)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {terms ? (
          <View style={styles.terms}>
            <Text style={styles.blockLabel}>Terms</Text>
            <PdfFormattedText text={terms} color={WARM} />
          </View>
        ) : null}

        <Text style={styles.footer} fixed>
          {company.name || 'Estimate'} - Thank you for the opportunity to earn
          your business.
        </Text>
      </Page>
    </Document>
  )
}
