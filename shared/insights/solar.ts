import type { BillReading } from '../contracts/bill.ts'
import type { Production } from '../contracts/production.ts'
import { panel } from '../rates/assumptions.ts'
import { daysIn } from './home.ts'

export const kilowattsOf = (panels: number) => (panels * panel.watts) / 1000

/**
 * What this many panels could make in one month of a typical year, in kWh.
 * `perKilowatt` is the production of 1 kW for each month, January first.
 */
export const monthOutput = (
  panels: number,
  perKilowatt: number[],
  month: number,
) => kilowattsOf(panels) * perKilowatt[month - 1]!

/** PVWatts models a year of 365 days. */
export const daysOfMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** What the panels could make in the days of one bill, in kWh. */
export function billOutput(
  bill: BillReading,
  panels: number,
  { monthly }: Production,
) {
  const start = Date.parse(bill.startsOn)
  let total = 0
  for (let day = 0; day < daysIn(bill); day++) {
    const month = new Date(start + day * 24 * 60 * 60 * 1000).getUTCMonth()
    total += monthly[month]! / daysOfMonth[month]!
  }
  return total * kilowattsOf(panels)
}
