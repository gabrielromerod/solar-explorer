import {
  billMonth,
  type BillReading,
  type RatePeriod,
  type Season,
} from '../contracts/bill.ts'
import { eveningShare } from './bill.ts'
import { printedPrice, seasons } from './home.ts'

/** Every month from the first bill to the last, with its bill if there is one. */
function monthsOf(bills: BillReading[]) {
  const byMonth = new Map(bills.map((bill) => [billMonth(bill), bill]))
  const known = [...byMonth.keys()].sort()
  const months: { month: string; bill?: BillReading }[] = []
  const [first, last] = [known[0], known.at(-1)]
  if (!first || !last) return months
  for (
    let [year, month] = first.split('-').map(Number) as [number, number];
    ;
  ) {
    const name = `${year}-${String(month).padStart(2, '0')}`
    months.push({ month: name, bill: byMonth.get(name) })
    if (name >= last) return months
    if (++month > 12) [year, month] = [year + 1, 1]
  }
}

export type MonthRow = {
  month: string
  /** False for a month nobody added a bill for. */
  added: boolean
  /** Each of these is missing when the bill doesn't print it. */
  bought?: number
  cost?: number
  eveningShare?: number
}

/** Use, cost and timing for each month of a home. */
export const monthRows = (bills: BillReading[]): MonthRow[] =>
  monthsOf(bills).map(({ month, bill }) => ({
    month,
    added: bill !== undefined,
    bought: bill?.imports,
    cost: bill?.monthCost,
    eveningShare: bill && eveningShare(bill),
  }))

/** Neighboring values that a line can join. It never crosses a gap. */
export function runs(values: (number | undefined)[]) {
  const found: { at: number; value: number }[][] = []
  values.forEach((value, at) => {
    if (value === undefined) return
    const current = found.at(-1)
    if (current?.at(-1)?.at === at - 1) current.push({ at, value })
    else found.push([{ at, value }])
  })
  return found
}

export type PriceLine = {
  season: Season
  period: RatePeriod
  /** One price for each month, or a gap. */
  prices: (number | undefined)[]
}

/** The printed price of each period over time. Seasons never share a line. */
export function priceLines(bills: BillReading[]) {
  const months = monthsOf(bills)
  const periods = ['on-peak', 'mid-peak', 'off-peak', 'super-off-peak'] as const
  const lines = seasons.flatMap((season) =>
    periods.map((period): PriceLine => ({
      season,
      period,
      prices: months.map(({ bill }) => {
        const rows = bill?.periods.filter(
          (row) => row.season === season && row.period === period,
        )
        return bill && rows?.length === 1
          ? printedPrice(rows[0]!, bill)
          : undefined
      }),
    })),
  )
  return {
    months: months.map(({ month }) => month),
    lines: lines.filter(({ prices }) =>
      prices.some((price) => price !== undefined),
    ),
  }
}
