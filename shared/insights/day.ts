import type { BillReading } from '../contracts/bill.ts'
import type { Position } from '../contracts/home.ts'
import type { Production } from '../contracts/production.ts'
import { peakHours, pricesOn, timePlanOf } from './home.ts'
import { californiaTime, dayKind, seasonOf } from './prices.ts'
import { kilowattsOf } from './solar.ts'
import { sunTimes } from './sun.ts'

const noonIn = (date: string) => new Date(date + 'T20:00Z')

/** Hours California's clock is ahead of standard time: 1 in summer, or 0. */
const clockShift = (date: string) => californiaTime(noonIn(date)).hour - 12

/** Minutes after midnight on a clock in California. */
const minutesOf = (moment: Date) => {
  const { hour, minute } = californiaTime(moment)
  return hour * 60 + minute
}

export type PriceStep = {
  from: number
  to: number
  /** Dollars per kWh, or undefined when the bill doesn't print it. */
  price?: number
  peak: boolean
}

/** Today's price for each part of a day, or nothing without a time plan. */
export function priceSteps(bill: BillReading, date: string): PriceStep[] {
  const plan = timePlanOf(bill)
  if (!plan) return []
  const season = seasonOf(Number(date.slice(5, 7)))
  const prices = pricesOn(bill, season)
  const [start, end] = peakHours(plan)
  const weekend = dayKind(new Date(date)) === 'weekend'
  const evening = {
    from: start,
    to: end,
    price: weekend ? prices?.weekendPeak : prices?.peak,
    peak: true,
  }
  const cheap = (from: number, to: number, price?: number) => ({
    from,
    to,
    price,
    peak: false,
  })
  return season === 'summer'
    ? [cheap(0, start, prices?.noon), evening, cheap(end, 24, prices?.noon)]
    : [
        cheap(0, 8, prices?.night),
        cheap(8, start, prices?.noon),
        evening,
        cheap(end, 24, prices?.night),
      ]
}

/**
 * The average kilowatts in each hour of a typical day of that month. PVWatts
 * reports standard time, so the hours move by one while clocks are ahead.
 */
export function solarHours(
  date: string,
  panels: number,
  { typicalDays }: Production,
) {
  const day = typicalDays[Number(date.slice(5, 7)) - 1]!
  const shift = clockShift(date)
  return day.map(
    (_, hour) => (day[(hour - shift + 24) % 24] ?? 0) * kilowattsOf(panels),
  )
}

/** Sunrise and sunset in minutes after midnight, on California's clock. */
export function sunMinutes(date: string, place: Position) {
  const { sunrise, sunset } = sunTimes(date, place)
  return { sunrise: minutesOf(sunrise), sunset: minutesOf(sunset) }
}

/** The next June 21 or December 21, the longest and the shortest day. */
export function nextSolstice(today: string, season: 'summer' | 'winter') {
  const day = season === 'summer' ? '-06-21' : '-12-21'
  const year = Number(today.slice(0, 4))
  return year + day >= today ? year + day : year + 1 + day
}
