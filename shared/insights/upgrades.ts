import type { Note } from '../contracts/analysis.ts'
import type { BillReading, Season, SolarVersion } from '../contracts/bill.ts'
import type { HomeAnswers } from '../contracts/home.ts'
import type { Production, RoofPlane } from '../contracts/production.ts'
import { battery, planning, solarPrice } from '../rates/assumptions.ts'
import { exportCredits, yearlySurplus, type TimePlan } from '../rates/sce.ts'
import { panelsFor, payOff, type Offer, type Saving } from './finance.ts'
import {
  cheapest,
  daysIn,
  exportValue,
  peakHours,
  seasons,
  tariffPrices,
  timePlanOf,
  yearDays,
  yearPrices,
  yearUsage,
  type Prices,
  type Use,
} from './home.ts'
import { hasPanels, programFor } from './nem.ts'
import { seasonOf } from './prices.ts'
import { roofNote, daysOfMonth, kilowattsOf } from './solar.ts'

type BySeason<T> = Record<Season, T>

/** kWh a battery could cover on an evening with this much use. */
export const covered = (evening: number) => Math.min(evening, battery.kwh)

/**
 * The yearly saving of covering some evening kWh with a battery. Charging it
 * gives up export credits, and whatever the sun can't provide is bought.
 */
export function batterySaving(
  evening: BySeason<number>,
  prices: BySeason<Prices>,
  version: SolarVersion | null,
  sent: BySeason<number> = { summer: Infinity, winter: Infinity },
) {
  let total = 0
  for (const season of seasons) {
    const kwh = covered(evening[season])
    if (!kwh) continue
    const { peak, weekendPeak } = prices[season]
    const charge = kwh / battery.efficiency
    const bought = cheapest(prices[season])
    const sun = version ? Math.min(charge, sent[season]) : 0
    const cost =
      (version ? sun * exportValue(version, prices[season], season) : 0) +
      (charge - sun) * bought
    const { weekday, weekend } = planning.yearDays
    total +=
      season === 'winter'
        ? yearDays(season) * (kwh * peak - cost)
        : weekday * (kwh * peak - cost) + weekend * (kwh * weekendPeak - cost)
  }
  return total
}

const bySeason = (monthly: number[]): BySeason<number> => {
  const total = { summer: 0, winter: 0 }
  monthly.forEach((kwh, i) => (total[seasonOf(i + 1)] += kwh))
  return total
}

/**
 * What added panels earn in a year. The panels a home has already cover its
 * days, so each new kWh is sent to SCE. Under net metering, a kWh beyond the
 * home's yearly use earns only the surplus payment.
 */
export function addedPanelSavings(
  made: BySeason<number>,
  prices: BySeason<Prices>,
  version: SolarVersion,
  stillBought = Infinity,
): Saving[] {
  const total = made.summer + made.winter
  const credited = version === 'solar-billing' ? total : stillBought
  const share = total ? Math.min(1, Math.max(0, credited / total)) : 0
  const value = seasons.reduce(
    (sum, season) =>
      sum + made[season] * exportValue(version, prices[season], season),
    0,
  )
  const panels = { wear: planning.panelWear }
  return [
    // Solar Billing export prices are set apart from retail prices.
    {
      ...panels,
      firstYear: value * share,
      grows: version !== 'solar-billing',
    },
    {
      ...panels,
      firstYear: total * (1 - share) * yearlySurplus.value,
      grows: false,
    },
  ].filter(({ firstYear }) => firstYear > 0)
}

const batteryWear = (firstYear: number): Saving => ({
  firstYear,
  grows: true,
  wear: planning.batteryWear,
})

const prime: TimePlan = 'TOU-D-PRIME'
/**
 * What the first panels on a home save. New solar is on the Solar Billing Plan
 * and TOU-D-PRIME. Each hour, the home uses its own solar before sending any.
 */
function firstPanels(
  kilowatts: number,
  { typicalDays }: Production,
  use: BySeason<Use>,
) {
  const [opens, closes] = peakHours(prime)
  let saving = 0
  const sent = { summer: 0, winter: 0 }
  const evening = { summer: 0, winter: 0 }
  typicalDays.forEach((day, i) => {
    const season = seasonOf(i + 1)
    const prices = tariffPrices(prime, season)
    const { weekday, weekend } = planning.yearDays
    const peak =
      season === 'winter'
        ? prices.peak
        : (weekday * prices.peak + weekend * prices.weekendPeak) /
          (weekday + weekend)
    const credits = exportCredits[season]
    const { day: sunHours } = exportCredits.hours
    for (let hour = 0; hour < 24; hour++) {
      // PVWatts keeps standard time. Summer clocks run an hour ahead.
      const made = day[(hour + (i >= 2 && i <= 9 ? 23 : 24)) % 24]! * kilowatts
      const isEvening = hour >= opens && hour < closes
      const isDay = hour >= 8 && hour < opens
      const needed =
        use[season][isEvening ? 'evening' : isDay ? 'noon' : 'night']
      const used = Math.min(made, needed)
      const price = isEvening ? peak : isDay ? prices.noon : prices.night
      const credit = isEvening
        ? credits.evening
        : hour >= sunHours[0] && hour < sunHours[1]
          ? credits.day
          : credits.night
      saving += daysOfMonth[i]! * (used * price + (made - used) * credit)
      if (!isEvening) sent[season] += daysOfMonth[i]! * (made - used)
      else evening[season] += daysOfMonth[i]! * (needed - used)
    }
  })
  for (const season of seasons) {
    sent[season] /= yearDays(season)
    evening[season] /= yearDays(season)
  }
  return { saving, sent, evening }
}

/** kWh still bought in a year after credits, when the bills show it. */
function netOfYear(bill: BillReading) {
  if (bill.history.length >= 12)
    return bill.history.slice(-12).reduce((sum, { net }) => sum + net, 0)
  // Partway through a year, only a surplus says anything.
  return bill.yearToDateNet !== undefined && bill.yearToDateNet < 0
    ? 0
    : undefined
}

export type Quotes = {
  /** Dollars for the panels and for the battery. */
  panels?: number | null
  battery?: number | null
  /** A yearly loan rate, such as 0.07. */
  loanRate?: number | null
  /** The first monthly payment of a lease for each upgrade. */
  leases?: Partial<Record<UpgradeId, number | null>>
}
export type UpgradeHome = {
  bill: BillReading
  earlierBills: BillReading[]
  answers: HomeAnswers
  /** What 1 kW of panels makes. */
  production?: Production
  /** The roof it was estimated for, if Google has a model of it. */
  planes?: RoofPlane[]
}
export type UpgradeId = 'panels' | 'battery' | 'both'
export type Upgrade = {
  id: UpgradeId
  /** The size of the panels compared, in kW. */
  kilowatts?: number
  panelCount?: number
  firstYear: number
  price: number
  quoted: boolean
  results: ReturnType<typeof payOff>
  notes: Note[]
}

/** The most a net metering home can add and keep its credit rules, in kW. */
export const netMeteringLimit = (kilowatts: number) =>
  Math.max(0.1 * kilowatts, 1)

const batteryPrice = battery.kwh * battery.pricePerKwh

/** Compares each upgrade the answers allow. Missing data leaves one out. */
export function compareUpgrades(
  { bill, earlierBills, answers, production, planes }: UpgradeHome,
  quotes: Quotes = {},
): Upgrade[] {
  const bills = [...earlierBills, bill]
  const solar = hasPanels(answers)
  const program = programFor(bill, answers)
  const version = solar ? (program?.version ?? 'nem2') : null
  const plan = timePlanOf(bill)
  const use = yearUsage(bills)
  const prices = yearPrices(bills)
  const notes: Note[] = [
    ...(bill.discounted ? (['before-discount'] as const) : []),
    ...(use && !(use.summer.known && use.winter.known)
      ? (['one-season'] as const)
      : []),
    ...(solar && (!program || program.decidedBy === 'assumed')
      ? (['nem2-assumed'] as const)
      : []),
  ]

  let kilowatts: number | undefined
  let panelSavings: Saving[] | undefined
  let batterySavings: Saving[] | undefined
  const panelNotes: Note[] = [roofNote(planes)]
  if (solar) {
    const count = answers.panelEstimate?.count
    if (production && prices && version) {
      const size = count === undefined ? 0 : kilowattsOf(count)
      kilowatts =
        version === 'solar-billing'
          ? planning.addedKilowatts
          : netMeteringLimit(size)
      if (!count) panelNotes.push('example-size')
      else if (answers.panelEstimate?.status === 'estimated')
        panelNotes.push('panels-estimated')
      const net = netOfYear(bill)
      if (version !== 'solar-billing' && net === undefined)
        panelNotes.push('year-unknown')
      const added = kilowatts
      panelSavings = addedPanelSavings(
        bySeason(production.monthly.map((kwh) => kwh * added)),
        prices,
        version,
        net,
      )
    }
    if (plan && use && prices && answers.habits.battery !== true) {
      const hours = peakHours(plan)[1] - peakHours(plan)[0]
      const daily =
        bill.exports === undefined ? Infinity : bill.exports / daysIn(bill)
      batterySavings = [
        batteryWear(
          batterySaving(
            {
              summer: use.summer.evening * hours,
              winter: use.winter.evening * hours,
            },
            prices,
            version,
            { summer: daily, winter: daily },
          ),
        ),
      ]
    }
  } else if (use) {
    const eveningHours = plan ? peakHours(plan)[1] - peakHours(plan)[0] : 5
    if (prices)
      batterySavings = [
        batteryWear(
          batterySaving(
            {
              summer: use.summer.evening * eveningHours,
              winter: use.winter.evening * eveningHours,
            },
            prices,
            null,
          ),
        ),
      ]
    if (production) {
      const yearly = seasons.reduce((sum, season) => {
        const { evening, noon, night } = use[season]
        return (
          sum +
          yearDays(season) *
            (evening * eveningHours + noon * 8 + night * (16 - eveningHours))
        )
      }, 0)
      const perKilowatt = production.monthly.reduce((a, b) => a + b, 0)
      if (perKilowatt > 0 && yearly > 0) {
        panelNotes.push('sce-prices')
        kilowatts = kilowattsOf(panelsFor(yearly / perKilowatt))
        const first = firstPanels(kilowatts, production, use)
        panelSavings = [
          {
            firstYear: first.saving,
            grows: true,
            wear: planning.panelWear,
          },
        ]
        const withPanels = batterySaving(
          first.evening,
          {
            summer: tariffPrices(prime, 'summer'),
            winter: tariffPrices(prime, 'winter'),
          },
          'solar-billing',
          first.sent,
        )
        return finish(batteryWear(withPanels))
      }
    }
  }
  return finish(batterySavings?.[0])

  function finish(batteryWithPanels?: Saving) {
    const panelCost =
      kilowatts === undefined
        ? 0
        : (quotes.panels ?? kilowatts * 1000 * solarPrice.perWatt)
    const batteryCost = quotes.battery ?? batteryPrice
    const make = (
      id: UpgradeId,
      savings: Saving[],
      offer: Pick<Offer, 'panelPrice' | 'batteryPrice'>,
      more: Note[],
    ): Upgrade => ({
      id,
      ...(id !== 'battery' &&
        kilowatts !== undefined && {
          kilowatts,
          panelCount: panelsFor(kilowatts),
        }),
      firstYear: savings.reduce((sum, { firstYear }) => sum + firstYear, 0),
      price: offer.panelPrice + offer.batteryPrice,
      quoted:
        (id === 'battery' || quotes.panels != null) &&
        (id === 'panels' || quotes.battery != null),
      results: payOff({
        ...offer,
        savings,
        loanRate: quotes.loanRate ?? undefined,
        leasePayment: quotes.leases?.[id] ?? undefined,
      }),
      notes: [...new Set([...notes, ...more])],
    })
    const found: Upgrade[] = []
    if (panelSavings)
      found.push(
        make(
          'panels',
          panelSavings,
          { panelPrice: panelCost, batteryPrice: 0 },
          panelNotes,
        ),
      )
    if (batterySavings)
      found.push(
        make(
          'battery',
          batterySavings,
          { panelPrice: 0, batteryPrice: batteryCost },
          [],
        ),
      )
    if (panelSavings && batteryWithPanels)
      found.push(
        make(
          'both',
          [...panelSavings, batteryWithPanels],
          { panelPrice: panelCost, batteryPrice: batteryCost },
          panelNotes,
        ),
      )
    return found
  }
}
