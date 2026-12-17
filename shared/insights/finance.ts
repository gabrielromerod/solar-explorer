import { battery, loan, panel, planning } from '../rates/assumptions.ts'
import { priceForecast } from '../rates/sce.ts'

/** How long the upgrade comparison looks ahead, in years. */
export const horizons = [10, 15, 20] as const
export type Horizon = (typeof horizons)[number]
export type Range = { low: number; high: number }

/** A saving that repeats each year, in today's dollars. */
export type Saving = {
  firstYear: number
  /** Whether it rises with electricity prices. */
  grows: boolean
  /** The part lost each year as the equipment ages. */
  wear: number
}

/** How many times today's price a later year has. Year 0 is the first one. */
export type Growth = (year: number) => number
export const steadyGrowth =
  (rate: number): Growth =>
  (year) =>
    (1 + rate) ** year

const { 2026: now, 2027: next, 2028: then, 2029: last } = priceForecast.dollars
/** CPUC's forecast to 2029, then a steady increase. */
export const forecastGrowth =
  (rate: number): Growth =>
  (year) =>
    [now, next, then][year] !== undefined
      ? [now, next, then][year]! / now
      : (last / now) * (1 + rate) ** (year - 3)

function add(years: number, of: (year: number) => number) {
  let total = 0
  for (let year = 0; year < years; year++) total += of(year)
  return total
}

export const savedOver = (savings: Saving[], growth: Growth, years: number) =>
  savings.reduce(
    (total, { firstYear, grows, wear }) =>
      total +
      add(
        years,
        (year) => firstYear * (grows ? growth(year) : 1) * (1 - wear) ** year,
      ),
    0,
  )

/** The monthly payment of a loan. */
export function payment(price: number, rate: number, years: number) {
  const monthly = rate / 12
  return monthly
    ? (price * monthly) / (1 - (1 + monthly) ** (-12 * years))
    : price / (12 * years)
}

/** Every loan payment so far, plus what is still owed. */
function loanCost(price: number, rate: number, years: number) {
  const term = planning.loanYears
  const each = payment(price, rate, term)
  const left = 12 * (term - years)
  const monthly = rate / 12
  const owed =
    left <= 0
      ? 0
      : monthly
        ? (each * (1 - (1 + monthly) ** -left)) / monthly
        : each * left
  return each * 12 * Math.min(years, term) + owed
}

/**
 * The second battery, bought when the first one wears out. The life it still
 * has at the end is taken off its price.
 */
const replacement = (price: number, years: number) =>
  years > battery.years ? (price * (years - battery.years)) / battery.years : 0

const leasePaid = (years: number) =>
  12 * add(years, (year) => (1 + planning.leaseIncrease) ** year)

export type Offer = {
  savings: Saving[]
  panelPrice: number
  batteryPrice: number
  /** A loan rate or a first monthly lease payment from a quote. */
  loanRate?: number
  leasePayment?: number
}
export type Result = {
  cash: Range
  loan: Range
  /** The highest first monthly payment that still saves money. */
  leaseLimit: number
  /** Known only with a payment from a quote. */
  lease?: Range
}

/** How far ahead each way to pay leaves the home. Negative means behind. */
export function payOff(
  { savings, panelPrice, batteryPrice, loanRate, leasePayment }: Offer,
  growths: { low: Growth; high: Growth } = {
    low: forecastGrowth(planning.priceGrowthAfter2029[0]),
    high: forecastGrowth(planning.priceGrowthAfter2029[1]),
  },
): Record<Horizon, Result> {
  const price = panelPrice + batteryPrice
  const result = (years: Horizon): Result => {
    const low = savedOver(savings, growths.low, years)
    const high = savedOver(savings, growths.high, years)
    const second = replacement(batteryPrice, years)
    const borrow = (rate: number) =>
      loanCost(price, loanRate ?? rate, years) + second
    const leased = leasePaid(years)
    return {
      cash: { low: low - price - second, high: high - price - second },
      loan: { low: low - borrow(loan.high), high: high - borrow(loan.low) },
      leaseLimit: Math.max(0, low / leased),
      ...(leasePayment !== undefined && {
        lease: {
          low: low - leasePayment * leased,
          high: high - leasePayment * leased,
        },
      }),
    }
  }
  return { 10: result(10), 15: result(15), 20: result(20) }
}

export const panelsFor = (kilowatts: number) =>
  Math.max(1, Math.round((kilowatts * 1000) / panel.watts))
