import { tou49 } from '../rates/sce.ts'

const california = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  month: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  hourCycle: 'h23',
})
const hour = 60 * 60 * 1000

function californiaTime(date: Date) {
  const parts = Object.fromEntries(
    california.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return {
    month: Number(parts.month),
    hour: Number(parts.hour),
    weekend: parts.weekday === 'Sat' || parts.weekday === 'Sun',
  }
}

/**
 * The price of one kWh on SCE's 4–9 pm plan, in dollars. Summer holidays cost
 * the same as weekends, which this doesn't know yet.
 */
export function priceAt(date: Date) {
  const { month, hour, weekend } = californiaTime(date)
  const evening = hour >= 16 && hour < 21
  const { summer, winter } = tou49
  if (month >= 6 && month <= 9)
    return !evening
      ? summer.other
      : weekend
        ? summer.weekendPeak
        : summer.weekdayPeak
  if (evening) return winter.evening
  return hour >= 8 && hour < 16 ? winter.day : winter.night
}

/** Today's price, and the next one with the California hour it starts. */
export function priceNow(date: Date) {
  const price = priceAt(date)
  const start = Math.floor(date.getTime() / hour) * hour
  for (let ahead = 1; ahead <= 24; ahead++) {
    const later = new Date(start + ahead * hour)
    const next = priceAt(later)
    if (next !== price) return { price, next, from: californiaTime(later).hour }
  }
  return { price, next: price, from: null }
}

export const isEvening = (date: Date) => {
  const { hour } = californiaTime(date)
  return hour >= 16 || hour < 7
}
