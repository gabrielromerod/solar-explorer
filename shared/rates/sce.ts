import type { Source } from '../contracts/analysis.ts'
import type { PlanId } from '../contracts/reading.ts'

const tariffs =
  'https://www.sce.com/regulatory/regulatory-information/tariff-books/rates-pricing-choices'

/** Where the prices on this page come from. Check it every quarter. */
export const touSource = {
  label: 'SCE Schedule TOU-D',
  url: tariffs,
  effectiveDate: '2026-10-01',
  checkedDate: '2026-12-15',
} as const satisfies Source

export type TimePlan = Exclude<PlanId, 'D'>

type TimePrices = {
  /** Local hours when the evening price starts and ends. */
  evening: readonly [number, number]
  summer: { weekdayPeak: number; weekendPeak: number; other: number }
  winter: { evening: number; night: number; day: number }
}

/**
 * Full prices in dollars per kWh: delivery, generation and per-kWh surcharges,
 * before the baseline credit. Winter days start at 8 am on every plan.
 */
export const timePrices = {
  'TOU-D-4-9PM': {
    evening: [16, 21],
    summer: { weekdayPeak: 0.604, weekendPeak: 0.461, other: 0.344 },
    winter: { evening: 0.519, night: 0.376, day: 0.334 },
  },
  'TOU-D-5-8PM': {
    evening: [17, 20],
    summer: { weekdayPeak: 0.737, weekendPeak: 0.53, other: 0.354 },
    winter: { evening: 0.571, night: 0.388, day: 0.334 },
  },
  'TOU-D-PRIME': {
    evening: [16, 21],
    summer: { weekdayPeak: 0.624, weekendPeak: 0.409, other: 0.278 },
    winter: { evening: 0.463, night: 0.315, day: 0.262 },
  },
} as const satisfies Record<TimePlan, TimePrices>

/** Plan D costs more once the use passes the baseline. */
export const tieredPrices = {
  upToBaseline: 0.314,
  aboveBaseline: 0.405,
  source: { ...touSource, label: 'SCE Schedule D' },
} as const

export const fixedPrices = {
  /** Taken off each kWh up to the baseline. Not on TOU-D-PRIME. */
  baselineCredit: 0.091,
  dailyCharge: 0.794,
  source: touSource,
} as const

/** Per-kWh charges that NEM 2 credits can't cover. */
export const nonbypassable = {
  value: 0.01164,
  source: { ...touSource, label: 'SCE Schedule NEM-ST and Statement H' },
} as const

/** Average dollars the Solar Billing Plan pays for each kWh sent. */
export const exportCredits = {
  summer: { day: 0.06, evening: 0.21, night: 0.12 },
  winter: { day: 0.03, evening: 0.1, night: 0.1 },
  /** Hours each value covers: 6 am to 4 pm, 4 to 9 pm, then the rest. */
  hours: { day: [6, 16], evening: [16, 21] },
  /** An extra credit for nine years, by the year of the application. */
  bonus: { 2026: 0.016, 2027: 0.008, years: 9 },
  source: {
    label: 'SCE Solar Billing Plan',
    url: 'https://www.sce.com/clean-energy-efficiency/solar-generating-your-own-power/billing-incentives/solar-billing-plan',
    effectiveDate: '2026-01-01',
    checkedDate: '2026-12-16',
  },
} as const

/** What SCE pays for each kWh made beyond a year's use. */
export const yearlySurplus = {
  value: 0.01943,
  source: {
    label: 'SCE net surplus compensation',
    url: 'https://www.sce.com/regulatory/regulatory-information/ferc-Standards-conduct/tariff-books/rates-pricing-choices/net-surplus-compensation',
    effectiveDate: '2026-12-01',
    checkedDate: '2026-12-16',
  },
} as const

/** The CPUC's forecast of SCE's average residential price. */
export const priceForecast = {
  dollars: { 2026: 0.328, 2027: 0.334, 2028: 0.352, 2029: 0.385 },
  source: {
    label: 'CPUC 2026 SB 695 report',
    url: 'https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/office-of-governmental-affairs-division/reports/2026/2026-sb-695-report---final.pdf',
    checkedDate: '2026-12-16',
  },
} as const

/** SCE's average residential price in past years. */
export const priceHistory = {
  dollars: { 2018: 0.163, 2025: 0.315 },
  source: {
    label: 'EIA-861',
    url: 'https://www.eia.gov/electricity/data/eia861/',
    checkedDate: '2026-12-16',
  },
} as const
