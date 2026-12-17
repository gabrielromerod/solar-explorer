import type { BillReading, Season, RatePeriod } from '../contracts/bill.ts'
import type { Insight } from '../contracts/analysis.ts'
import { timePrices, touSource } from '../rates/sce.ts'
import { eveningShare } from './bill.ts'

/** Compare like units on the bill, even if the billing cycles differ in length. */
export function billInsights(bill: BillReading): Insight[] {
  const daily = bill.dailyUse
  if (!daily || daily.lastYear <= 0 || daily.thisYear < 0) return []
  const change = (daily.thisYear - daily.lastYear) / daily.lastYear
  if (Math.abs(change) + Number.EPSILON < 0.05) return []
  return [
    {
      id: 'W5',
      values: { ...daily, change },
      estimated: false,
      sources: [
        {
          label: 'SCE bill · daily average electricity usage',
          url: 'https://www.sce.com/customer-service-center/help-center/solar/net-energy-metering/understanding-nem-bill',
          checkedDate: touSource.checkedDate,
        },
      ],
    },
  ]
}

/** Compare the same two printed components. Fees and baseline adjustments
 * cannot reliably be assigned to an hour on a mixed-season statement. */
export function seasonalRates(bill: BillReading) {
  if (!bill.plan || bill.plan === 'D') return []
  const seasons: Season[] = ['summer', 'winter']
  return seasons.flatMap((season) => {
    const rows = bill.periods.filter((row) => row.season === season)
    const combined = (period: RatePeriod) => {
      const matches = rows.filter((row) => row.period === period)
      const row = matches[0]
      return matches.length === 1 &&
        row?.delivery !== undefined &&
        row.generation !== undefined
        ? row.delivery + row.generation
        : undefined
    }
    const day = combined(season === 'summer' ? 'off-peak' : 'super-off-peak')
    const peak = combined(season === 'summer' ? 'on-peak' : 'mid-peak')
    if (day === undefined || peak === undefined || day < 0 || peak < 0)
      return []
    return [{ season, day, peak, gap: peak - day }]
  })
}

export function reportFor(bill: BillReading) {
  const plan = bill.plan
  const share = plan && plan !== 'D' ? eveningShare(bill) : undefined
  const evening = plan && plan !== 'D' ? timePrices[plan].evening : undefined
  const hours = evening && `${evening[0] - 12}–${evening[1] - 12} pm`
  const bought = bill.periods.reduce((sum, row) => sum + (row.imports ?? 0), 0)
  const known =
    share !== undefined &&
    (bill.imports === undefined || Math.abs(bill.imports - bought) < 0.01)
  const change = billInsights(bill).find((item) => item.id === 'W5')?.values
    .change
  const rates = seasonalRates(bill)
  const shift = rates.length > 0 && rates.every((row) => row.gap > 0)
  const exports = bill.exports
  const imports = bill.imports
  const net =
    bill.net ??
    (exports !== undefined && imports !== undefined
      ? imports - exports
      : undefined)
  return {
    hours,
    rates,
    credits: bill.periods.flatMap((row) =>
      row.netCredits && row.net !== undefined && row.net < 0
        ? [
            {
              ...row.netCredits,
              period: row.period,
              season: row.season,
              kwh: -row.net,
              total: row.netCredits.delivery + row.netCredits.generation,
            },
          ]
        : [],
    ),
    change,
    net,
    evening: known
      ? { share, kwh: Math.round(bought * share), bought }
      : undefined,
    advice:
      shift && evening
        ? `Try running laundry around noon instead of ${hours} on weekdays.`
        : undefined,
    source: touSource,
  }
}
