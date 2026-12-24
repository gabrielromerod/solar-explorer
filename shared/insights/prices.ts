import type { RatePeriod, Season } from '../contracts/bill.ts'
import { timePrices, type TimePlan } from '../rates/sce.ts'

const california = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
})
const hour = 60 * 60 * 1000
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** A date and an hour on a clock in California. */
export function californiaTime(date: Date) {
  const parts = Object.fromEntries(
    california.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return {
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: weekdays.indexOf(parts.weekday!),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    date: [parts.year, parts.month, parts.day]
      .map((part) => part!.padStart(2, '0'))
      .join('-'),
  }
}
type LocalTime = Pick<
  ReturnType<typeof californiaTime>,
  'month' | 'day' | 'weekday' | 'hour'
>

/** SCE's summer runs from June 1 to September 30. */
export const seasonOf = (month: number): Season =>
  month >= 6 && month <= 9 ? 'summer' : 'winter'

/**
 * Summer days that cost the same as a weekend. A holiday on a Sunday moves to
 * Monday. Winter prices are the same every day, so winter holidays don't matter.
 */
function isWeekendPrice({ month, day, weekday }: LocalTime) {
  if (weekday === 0 || weekday === 6) return true
  const laborDay = month === 9 && weekday === 1 && day <= 7
  const independenceDay =
    month === 7 && (day === 4 || (day === 5 && weekday === 1))
  return laborDay || independenceDay
}

function rateFor(time: LocalTime, plan: TimePlan) {
  const { evening, summer, winter } = timePrices[plan]
  const inEvening = time.hour >= evening[0] && time.hour < evening[1]
  const rate = (period: RatePeriod, price: number) => ({ period, price })
  if (seasonOf(time.month) === 'summer')
    return !inEvening
      ? rate('off-peak', summer.other)
      : isWeekendPrice(time)
        ? rate('mid-peak', summer.weekendPeak)
        : rate('on-peak', summer.weekdayPeak)
  if (inEvening) return rate('mid-peak', winter.evening)
  return time.hour >= 8 && time.hour < evening[0]
    ? rate('super-off-peak', winter.day)
    : rate('off-peak', winter.night)
}

/** Summer weekdays, summer weekends with holidays, and winter days. */
export type DayKind = 'weekday' | 'weekend' | 'winter'

export function dayKind(date: Date): DayKind {
  const month = date.getUTCMonth() + 1
  if (seasonOf(month) === 'winter') return 'winter'
  const day = date.getUTCDate()
  const weekday = date.getUTCDay()
  return isWeekendPrice({ month, day, weekday, hour: 0 })
    ? 'weekend'
    : 'weekday'
}

/** SCE's price period and full price, in dollars per kWh, at a moment. */
export const rateAt = (date: Date, plan: TimePlan = 'TOU-D-4-9PM') =>
  rateFor(californiaTime(date), plan)

/** Today's price, and the next one with the California hour it starts. */
export function priceNow(date: Date, plan?: TimePlan) {
  const { price } = rateAt(date, plan)
  const start = Math.floor(date.getTime() / hour) * hour
  for (let ahead = 1; ahead <= 24; ahead++) {
    const later = new Date(start + ahead * hour)
    const next = rateAt(later, plan).price
    if (next !== price) return { price, next, from: californiaTime(later).hour }
  }
  return { price, next: price, from: null }
}

export const isEvening = (date: Date) => {
  const { hour } = californiaTime(date)
  return hour >= 16 || hour < 7
}
