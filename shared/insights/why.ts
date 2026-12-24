import type { Insight } from '../contracts/analysis.ts'
import type { BillReading } from '../contracts/bill.ts'
import { touSource } from '../rates/sce.ts'
import {
  daysIn,
  flatShare,
  mainSeason,
  monthDays,
  peakKwh,
  peakOf,
  priceNotes,
  pricesOn,
  printedPrice,
  timePlanOf,
} from './home.ts'
import { seasonOf } from './prices.ts'

/** Where the numbers printed on a bill come from. */
export const billSource = {
  label: 'Your bill, read with SCE’s bill guide',
  url: 'https://www.sce.com/sites/default/files/custom-files/PDF_Files/Time-of-Use_TOU_Bill_Guide_20251113.pdf',
  checkedDate: touSource.checkedDate,
} as const

type Group = { kwh: number; cost: number }

/**
 * Use and cost for each price, or undefined when a line is missing. Two bills
 * in different seasons have different periods, so those compare only evenings
 * with the rest of the day.
 */
function groupsOf(bill: BillReading, byPeriod: boolean) {
  const groups = new Map<string, Group>()
  for (const row of bill.periods) {
    const price = printedPrice(row, bill)
    // Net metering bills charge for the difference, not for each purchase.
    if (
      price === undefined ||
      row.imports === undefined ||
      row.net !== undefined
    )
      return undefined
    const evening = row.period === 'on-peak' || row.period === 'mid-peak'
    const key = byPeriod
      ? row.season + row.period
      : evening
        ? 'evening'
        : 'other'
    const group = groups.get(key) ?? { kwh: 0, cost: 0 }
    group.kwh += row.imports
    group.cost += row.imports * price
    groups.set(key, group)
  }
  return groups.size ? groups : undefined
}

export type Change = {
  use: number
  timing: number
  price: number
  total: number
  kwh: number
}

/**
 * Splits a change in energy cost into using more or less, using it at other
 * times, and new prices. The three parts add up exactly to the change.
 */
export function changeBetween(
  before: BillReading,
  after: BillReading,
): Change | undefined {
  if (timePlanOf(before) === undefined || timePlanOf(after) === undefined)
    return undefined
  const seasons = ({ periods }: BillReading) =>
    [...new Set(periods.map((row) => row.season))].sort().join()
  const byPeriod =
    before.plan === after.plan && seasons(before) === seasons(after)
  const old = groupsOf(before, byPeriod)
  const now = groupsOf(after, byPeriod)
  if (!old || !now) return undefined
  const total = (groups: Map<string, Group>, key: keyof Group) =>
    [...groups.values()].reduce((sum, group) => sum + group[key], 0)
  const [kwh0, kwh1] = [total(old, 'kwh'), total(now, 'kwh')]
  if (!kwh0 || !kwh1) return undefined
  const use = (kwh1 - kwh0) * (total(old, 'cost') / kwh0)
  let timing = 0
  let price = 0
  for (const key of new Set([...old.keys(), ...now.keys()])) {
    const a = old.get(key) ?? { kwh: 0, cost: 0 }
    const b = now.get(key) ?? { kwh: 0, cost: 0 }
    const newPrice = b.kwh ? b.cost / b.kwh : undefined
    // A period used for the first time has no old price, so nothing rose.
    const oldPrice = a.kwh ? a.cost / a.kwh : (newPrice ?? 0)
    timing += kwh1 * (b.kwh / kwh1 - a.kwh / kwh0) * oldPrice
    price += b.kwh * ((newPrice ?? oldPrice) - oldPrice)
  }
  return {
    use,
    timing,
    price,
    total: total(now, 'cost') - total(old, 'cost'),
    kwh: kwh1 - kwh0,
  }
}

/** How much of the kWh and of their cost falls in the most expensive hours. */
export function peakShares(bill: BillReading) {
  const groups = groupsOf(bill, true)
  if (!groups || timePlanOf(bill) === undefined) return undefined
  let kwh = 0
  let cost = 0
  const peak = { kwh: 0, cost: 0 }
  for (const [key, group] of groups) {
    kwh += group.kwh
    cost += group.cost
    if (
      key === 'summer' + peakOf('summer') ||
      key === 'winter' + peakOf('winter')
    ) {
      peak.kwh += group.kwh
      peak.cost += group.cost
    }
  }
  return kwh > 0 && cost > 0
    ? { kwh: peak.kwh / kwh, cost: peak.cost / cost }
    : undefined
}

const monthOf = (date: string) => Number(date.slice(5, 7))

function seasonChange(
  bill: BillReading,
  before: BillReading | undefined,
): Insight[] {
  const plan = timePlanOf(bill)
  const kwh = peakKwh(bill)
  const to = seasonOf(monthOf(bill.endsOn))
  const from =
    seasonOf(monthOf(bill.startsOn)) !== to
      ? seasonOf(monthOf(bill.startsOn))
      : before
        ? mainSeason(before)
        : to
  if (!plan || !kwh || from === to) return []
  const prices = {
    old:
      before && mainSeason(before) === from
        ? pricesOn(before, from)
        : pricesOn(bill, from),
    now: pricesOn(bill, to),
  }
  if (!prices.old || !prices.now) return []
  const monthly = (kwh / daysIn(bill)) * monthDays
  return [
    {
      id: 'W3',
      values: {
        difference: (prices.now.peak - prices.old.peak) * monthly,
        before: prices.old.peak,
        after: prices.now.peak,
        kwh: monthly,
      },
      labels: { season: to },
      notes: priceNotes(bill, prices.now.printed ? prices.old : prices.now),
      estimated: true,
      sources: [billSource, touSource],
    },
  ]
}

/** Why the bill is what it is. `before` is the bill saved before this one. */
export function whyRules(
  bill: BillReading,
  before: BillReading | undefined,
): Insight[] {
  const found: Insight[] = []
  const plan = timePlanOf(bill)
  const change = before && changeBetween(before, bill)
  if (change && change.kwh < 0 && change.total > 0)
    found.push({
      id: 'W1',
      values: change,
      notes: priceNotes(bill),
      estimated: false,
      sources: [billSource],
    })
  const shares = peakShares(bill)
  if (plan && shares && !change && shares.kwh > flatShare(bill, plan))
    found.push({
      id: 'W2',
      values: { ...shares, flat: flatShare(bill, plan) },
      labels: { season: mainSeason(bill) },
      notes: priceNotes(bill),
      estimated: false,
      sources: [billSource, touSource],
    })
  found.push(...seasonChange(bill, before))
  if (bill.otherAmounts.length) {
    const amounts = bill.otherAmounts.map(({ amount }) => amount)
    const known = amounts.every((amount) => amount !== undefined)
    found.push({
      id: 'W4',
      values: known
        ? { amount: amounts.reduce((sum: number, each) => sum + each!, 0) }
        : {},
      labels: {
        kinds: [...new Set(bill.otherAmounts.map(({ kind }) => kind))].join(),
      },
      estimated: false,
      sources: [billSource],
    })
  }
  const daily = bill.dailyUse
  if (daily && daily.lastYear > 0 && daily.thisYear >= 0) {
    const share = (daily.thisYear - daily.lastYear) / daily.lastYear
    if (Math.abs(share) + Number.EPSILON >= 0.05)
      found.push({
        id: 'W5',
        values: { ...daily, change: share },
        labels: { measure: bill.solar ? 'net' : 'use' },
        estimated: false,
        sources: [
          {
            label: 'Daily average on your SCE bill',
            url: 'https://www.sce.com/customer-service-center/help-center/solar/net-energy-metering/understanding-nem-bill',
            checkedDate: billSource.checkedDate,
          },
        ],
      })
  }
  return found
}
