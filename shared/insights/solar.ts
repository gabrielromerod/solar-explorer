import { daysIn, type BillReading } from '../contracts/bill.ts'
import type { Note } from '../contracts/analysis.ts'
import type { Production, RoofPlane } from '../contracts/production.ts'
import { panel, planning } from '../rates/assumptions.ts'

/** The roof to estimate for when Google has no model of it. */
export const assumedPlanes: RoofPlane[] = [{ ...planning.usualRoof, share: 1 }]

export const roofNote = (planes: RoofPlane[] | undefined): Note =>
  planes ? 'roof-measured' : 'roof-assumed'

const compass = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
]
/**
 * A roof in words, such as "22° facing south (70%) and 21° facing west (30%)".
 * Sides facing the same way count as one, with their average slope.
 */
export function describeRoof(planes: RoofPlane[]) {
  const sides = new Map<string, { tilt: number; share: number }>()
  for (const { tilt, direction, share } of planes) {
    const way =
      tilt < 2.5 ? '' : ' facing ' + compass[Math.round(direction / 45) % 8]
    const side = sides.get(way) ?? { tilt: 0, share: 0 }
    const total = side.share + share
    sides.set(way, {
      tilt: (side.tilt * side.share + tilt * share) / total,
      share: total,
    })
  }
  const words = [...sides]
    .sort(([, a], [, b]) => b.share - a.share)
    .map(([way, { tilt, share }]) => ({
      name: way ? Math.round(tilt) + '°' + way : 'flat',
      share,
    }))
  if (words.length === 1) return words[0]!.name
  return new Intl.ListFormat('en-US').format(
    words.map(({ name, share }) => `${name} (${Math.round(share * 100)}%)`),
  )
}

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
  const cursor = new Date(bill.startsOn)
  let remaining = daysIn(bill)
  let total = 0
  while (remaining > 0) {
    const month = cursor.getUTCMonth()
    const first = cursor.getUTCDate()
    cursor.setUTCMonth(month + 1, 0)
    const length = cursor.getUTCDate()
    const covered = Math.min(remaining, length - first + 1)
    total += monthly[month]! * (covered / length)
    remaining -= covered
    cursor.setUTCDate(length + 1)
  }
  return total * kilowattsOf(panels)
}
