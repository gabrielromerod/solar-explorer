import type { Note } from '../contracts/analysis.ts'
import type {
  BillPeriod,
  BillReading,
  RatePeriod,
  Season,
} from '../contracts/bill.ts'
import { loads, planning } from '../rates/assumptions.ts'
import {
  exportCredits,
  nonbypassable,
  timePrices,
  type TimePlan,
} from '../rates/sce.ts'
import type { SolarVersion } from '../contracts/bill.ts'
import { dayKind, seasonOf, type DayKind } from './prices.ts'

const dayLength = 24 * 60 * 60 * 1000
/** Days in an average month. */
export const monthDays = 365 / 12
export const seasons = ['summer', 'winter'] as const

/** SCE counts the first and the last day of a billing period. */
export const daysIn = ({ startsOn, endsOn }: BillReading) =>
  Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / dayLength) + 1

export function daysByKind(bill: BillReading): Record<DayKind, number> {
  const days = { weekday: 0, weekend: 0, winter: 0 }
  const start = Date.parse(bill.startsOn)
  for (let day = 0; day < daysIn(bill); day++)
    days[dayKind(new Date(start + day * dayLength))]++
  return days
}

const daysOf = (days: Record<DayKind, number>, season: Season) =>
  season === 'winter' ? days.winter : days.weekday + days.weekend

/** The season that covers most of a bill. A tie goes to the newer one. */
export function mainSeason(bill: BillReading): Season {
  const days = daysByKind(bill)
  const [summer, winter] = [daysOf(days, 'summer'), days.winter]
  return summer === winter
    ? seasonOf(Number(bill.endsOn.slice(5, 7)))
    : summer > winter
      ? 'summer'
      : 'winter'
}

export const timePlanOf = ({ plan }: BillReading): TimePlan | undefined =>
  plan === 'D' ? undefined : plan

/** The period with the highest price of its season. */
export const peakOf = (season: Season): RatePeriod =>
  season === 'summer' ? 'on-peak' : 'mid-peak'

/** The price printed on one line of the bill, with the charges on every kWh. */
export const printedPrice = (
  { delivery, generation }: BillPeriod,
  { surcharge = 0 }: BillReading,
) =>
  delivery === undefined || generation === undefined
    ? undefined
    : delivery + generation + surcharge

/** Dollars per kWh in one season, by when the electricity is used. */
export type Prices = {
  /** On weekdays. In winter every day costs the same. */
  peak: number
  weekendPeak: number
  noon: number
  night: number
  /** Whether every price was printed on the bill. */
  printed: boolean
}

export function tariffPrices(plan: TimePlan, season: Season): Prices {
  const { summer, winter } = timePrices[plan]
  return season === 'summer'
    ? {
        peak: summer.weekdayPeak,
        weekendPeak: summer.weekendPeak,
        noon: summer.other,
        night: summer.other,
        printed: false,
      }
    : {
        peak: winter.evening,
        weekendPeak: winter.evening,
        noon: winter.day,
        night: winter.night,
        printed: false,
      }
}

/**
 * The prices on a bill. SCE's own table fills what a bill doesn't print, but
 * never for community power, because another company sets part of that price.
 */
export function pricesOn(
  bill: BillReading,
  season: Season,
): Prices | undefined {
  const plan = timePlanOf(bill)
  const price = (period: RatePeriod) => {
    const rows = bill.periods.filter(
      (row) => row.season === season && row.period === period,
    )
    return rows.length === 1 ? printedPrice(rows[0]!, bill) : undefined
  }
  const summer = season === 'summer'
  const printed = {
    peak: price(peakOf(season)),
    weekendPeak: price('mid-peak'),
    noon: price(summer ? 'off-peak' : 'super-off-peak'),
    night: price('off-peak'),
  }
  const table = plan && !bill.community ? tariffPrices(plan, season) : undefined
  const complete = Object.values(printed).every((each) => each !== undefined)
  if (!plan || (!table && !complete)) return undefined
  return {
    peak: printed.peak ?? table!.peak,
    weekendPeak: printed.weekendPeak ?? table!.weekendPeak,
    noon: printed.noon ?? table!.noon,
    night: printed.night ?? table!.night,
    printed: complete,
  }
}

export const peakHours = (plan: TimePlan) => timePrices[plan].evening
const hoursOf = (plan: TimePlan) => peakHours(plan)[1] - peakHours(plan)[0]

/** The average price of using power at any time from 4 to 9 pm, every day. */
export function eveningPrice(prices: Prices, plan: TimePlan) {
  const share = hoursOf(plan) / 5
  const peak = (5 * prices.peak + 2 * prices.weekendPeak) / 7
  return share * peak + ((1 - share) * (prices.noon + prices.night)) / 2
}

/** The share of 4 to 9 pm that has the evening price. */
export const peakShareOfEvening = (plan: TimePlan) => hoursOf(plan) / 5

export const cheapest = ({ noon, night }: Prices) => Math.min(noon, night)

/** What SCE credits for a kWh sent around noon. */
export const exportValue = (
  version: SolarVersion,
  prices: Pick<Prices, 'noon'>,
  season: Season,
) =>
  version === 'solar-billing'
    ? exportCredits[season].day
    : prices.noon - (version === 'nem2' ? nonbypassable.value : 0)

/** kWh bought at the highest price of the season, or undefined. */
export function peakKwh(bill: BillReading) {
  let total = 0
  for (const { season, period, imports } of bill.periods) {
    if (imports === undefined || period.startsWith('tier')) return undefined
    if (period === peakOf(season)) total += imports
  }
  return bill.periods.length ? total : undefined
}

/** The share of the hours in a bill that have the highest price. */
export function flatShare(bill: BillReading, plan: TimePlan) {
  const { weekday, winter } = daysByKind(bill)
  return ((weekday + winter) * hoursOf(plan)) / (daysIn(bill) * 24)
}

/** Average kWh bought in an hour, by when it is used. */
export type Use = {
  evening: number
  noon: number
  night: number
  /** Whether it comes from a bill of this season. */
  known: boolean
}
/** Fewer days than this say little about a season. */
const enoughDays = 14

function usageOn(bill: BillReading, season: Season): Use | undefined {
  const plan = timePlanOf(bill)
  const days = daysOf(daysByKind(bill), season)
  const rows = bill.periods.filter((row) => row.season === season)
  if (!plan || days < enoughDays || !rows.length) return undefined
  const kwh = { evening: 0, noon: 0, night: 0 }
  for (const { period, imports } of rows) {
    if (imports === undefined) return undefined
    if (period === 'on-peak' || period === 'mid-peak') kwh.evening += imports
    else if (period === 'super-off-peak') kwh.noon += imports
    else kwh.night += imports
  }
  const evening = hoursOf(plan)
  const noon = peakHours(plan)[0] - 8
  const rest = 24 - evening
  // Summer has one price outside the evening, so its use is spread evenly.
  const flat = kwh.night / (days * rest)
  return {
    evening: kwh.evening / (days * evening),
    noon: season === 'summer' ? flat : kwh.noon / (days * noon),
    night: season === 'summer' ? flat : kwh.night / (days * (rest - noon)),
    known: true,
  }
}

/** The use in each season, taking the newest bill that shows it. */
export function yearUsage(bills: BillReading[]) {
  const find = (season: Season) => {
    for (const bill of bills.toReversed()) {
      const use = usageOn(bill, season)
      if (use) return use
    }
  }
  const summer = find('summer')
  const winter = find('winter')
  const other = summer ?? winter
  return (
    other && {
      summer: summer ?? { ...other, known: false },
      winter: winter ?? { ...other, known: false },
    }
  )
}

/** The prices in each season, from the newest bill that prints them. */
export function yearPrices(bills: BillReading[]) {
  const newest = bills.at(-1)
  if (!newest) return undefined
  const find = (season: Season) =>
    bills
      .toReversed()
      .filter(({ plan }) => plan === newest.plan)
      .map((bill) => pricesOn(bill, season))
      .find((prices) => prices?.printed) ?? pricesOn(newest, season)
  const summer = find('summer')
  const winter = find('winter')
  return summer && winter ? { summer, winter } : undefined
}

export type CarUse = { kwhPerMile: number }
export const usualCar: CarUse = loads.car

/** Labels that apply to every price taken from this bill. */
export const priceNotes = (bill: BillReading, prices?: Prices): Note[] => [
  ...(prices && !prices.printed ? (['sce-prices'] as const) : []),
  ...(bill.discounted ? (['before-discount'] as const) : []),
]

export const yearDays = (season: Season) =>
  season === 'winter'
    ? planning.yearDays.winter
    : planning.yearDays.weekday + planning.yearDays.weekend
