import type { Insight, Note } from '../contracts/analysis.ts'
import type { Habits, SolarProgram } from '../contracts/home.ts'
import type { BillReading } from '../contracts/bill.ts'
import { loads, planning } from '../rates/assumptions.ts'
import { exportCredits, tieredPrices, touSource } from '../rates/sce.ts'
import {
  cheapest,
  daysIn,
  eveningPrice,
  exportValue,
  flatShare,
  mainSeason,
  monthDays,
  peakKwh,
  peakShareOfEvening,
  priceNotes,
  pricesOn,
  printedPrice,
  timePlanOf,
  usualCar,
  type CarUse,
} from './home.ts'
import { billSource, peakShares } from './why.ts'

export type Saver = {
  bill: BillReading
  habits: Habits
  solar: boolean
  program: SolarProgram | null
}

const weeksInMonth = monthDays / 7
const spread = (value: number) => ({
  low: value * (1 - planning.applianceRange),
  high: value * (1 + planning.applianceRange),
})

/** The kWh an electric car needs in a month, measured at the wall. */
export const carKwh = (weeklyMiles: number | null, car: CarUse = usualCar) =>
  ((weeklyMiles === null ? loads.car.milesPerYear : (weeklyMiles * 365) / 7) /
    12) *
  car.kwhPerMile

/** Changes to when things run, with the dollars each saves in a month. */
export function savingRules(
  { bill, habits, solar, program }: Saver,
  car: CarUse = usualCar,
): Insight[] {
  const plan = timePlanOf(bill)
  const season = mainSeason(bill)
  const prices = pricesOn(bill, season)
  if (!plan || !prices) return []
  const version = program?.version ?? 'nem2'
  const atPeak = peakShareOfEvening(plan)
  // Summer weekends cost less, so only five of seven days have the top price.
  const peakDays = season === 'summer' ? 5 / 7 : 1
  const apart = prices.peak - cheapest(prices)
  const { airConditioning, dryerLoads, dishwasherRuns, ev, charging } = habits
  const weekly = (count: number, kwh: number) =>
    count * weeksInMonth * kwh * peakDays * atPeak

  const cooling =
    airConditioning && season === 'summer'
      ? loads.airConditioner.kilowatts * monthDays * peakDays
      : 0
  const dryer = weekly(dryerLoads, loads.dryer.kwhPerLoad)
  const dishes = weekly(dishwasherRuns, loads.dishwasher.kwhPerRun)
  const drives = ev === 'yes' ? carKwh(habits.weeklyMiles, car) : 0
  const parked = charging === 'evening' ? drives * peakDays * atPeak : 0
  const [least, most] = planning.shiftedCoolingHours
  const asked = cooling * ((least + most) / 2) + dryer + dishes + parked
  // Nobody can move more electricity than they bought in those hours.
  const bought = peakKwh(bill)
  const limit =
    bought === undefined || !asked
      ? 1
      : Math.min(1, ((bought / daysIn(bill)) * monthDays) / asked)

  const notes: Note[] = [
    ...priceNotes(bill, prices),
    ...(solar && (!program || program.decidedBy === 'assumed')
      ? (['nem2-assumed'] as const)
      : []),
  ]
  const priced = [prices.printed ? billSource : touSource]
  const make = (
    id: Insight['id'],
    saving: number,
    values: Insight['values'],
    sources: Insight['sources'],
    range = spread(saving),
    more: Note[] = [],
  ): Insight[] =>
    saving > 0
      ? [
          {
            id,
            values: { ...values, saving, limit },
            range,
            labels: { season },
            notes: [...notes, ...more],
            estimated: true,
            sources: [...priced, ...sources],
          },
        ]
      : []

  const found: Insight[] = []
  const coolingGain = solar
    ? prices.peak - exportValue(version, prices, season)
    : apart
  found.push(
    ...make(
      solar ? 'A1' : 'A2',
      cooling * ((least + most) / 2) * coolingGain * limit,
      {
        kilowatts: loads.airConditioner.kilowatts,
        days: monthDays * peakDays,
        gain: coolingGain,
      },
      [loads.airConditioner.source],
      {
        low: cooling * least * coolingGain * limit,
        high: cooling * most * coolingGain * limit,
      },
    ),
    ...make(
      'L1',
      dryer * apart * limit,
      { count: dryerLoads, kwh: dryer, gain: apart },
      [loads.dryer.source],
    ),
    ...make(
      'L2',
      dishes * apart * limit,
      { count: dishwasherRuns, kwh: dishes, gain: apart },
      [loads.dishwasher.source],
    ),
  )

  const shares = peakShares(bill)
  const share = shares?.kwh
  const quiet = !airConditioning && !dryerLoads && !dishwasherRuns
  if (quiet && bought && share !== undefined && share > flatShare(bill, plan)) {
    const moved = (bought / daysIn(bill)) * monthDays * planning.shiftedShare
    found.push(
      ...make('L3', moved * apart, { kwh: moved, gain: apart }, [], {
        low: moved * apart,
        high: moved * apart,
      }),
    )
  }

  if (drives) {
    const evening = eveningPrice(prices, plan)
    const now =
      charging === 'evening'
        ? evening
        : charging === 'night'
          ? prices.night
          : undefined
    const miles: Note[] = habits.weeklyMiles === null ? ['usual-miles'] : []
    if (now !== undefined && solar) {
      const credit = exportValue(version, prices, season)
      const kwh = drives * (charging === 'evening' ? limit : 1)
      found.push(
        ...make(
          'E2',
          kwh * (now - credit),
          { kwh, now, credit },
          [
            loads.car.source,
            ...(version === 'solar-billing' ? [exportCredits.source] : []),
          ],
          undefined,
          miles,
        ),
      )
    }
    if (charging === 'evening' && !solar) {
      const kwh = drives * limit
      found.push(
        ...make(
          'E3',
          kwh * (evening - prices.night),
          { kwh, now: evening, night: prices.night, day: prices.noon },
          [loads.car.source],
          undefined,
          miles,
        ),
      )
    }
  }
  return found
}

/** What an electric car costs now, or would cost. */
export function carRules(
  { bill, habits, solar, program }: Saver,
  car: CarUse = usualCar,
): Insight[] {
  const { ev, charging, weeklyMiles } = habits
  if (ev !== 'yes' && ev !== 'planning') return []
  const plan = timePlanOf(bill)
  const season = mainSeason(bill)
  const prices = pricesOn(bill, season)
  const kwh = carKwh(weeklyMiles, car)
  let day: number
  let evening: number
  let night: number
  if (plan && prices) {
    day = solar
      ? exportValue(program?.version ?? 'nem2', prices, season)
      : prices.noon
    evening = eveningPrice(prices, plan)
    night = prices.night
  } else if (bill.plan === 'D') {
    // A car's use comes on top of the rest, so it has the higher step's price.
    const top = bill.periods.find(({ period }) => period === 'tier-2')
    const price = top
      ? printedPrice(top, bill)
      : bill.community
        ? undefined
        : tieredPrices.aboveBaseline
    if (price === undefined) return []
    day = evening = night = price
  } else return []
  const notes: Note[] = [
    ...priceNotes(bill, prices),
    ...(weeklyMiles === null ? (['usual-miles'] as const) : []),
    ...(ev === 'yes' && charging === null && night !== evening
      ? (['night-charging-assumed'] as const)
      : []),
    ...(solar && (!program || program.decidedBy === 'assumed')
      ? (['nem2-assumed'] as const)
      : []),
  ]
  const common = {
    labels: { season },
    notes,
    estimated: true,
    sources: [
      prices?.printed === false ? touSource : billSource,
      loads.car.source,
    ],
  }
  if (ev === 'planning')
    return [
      {
        id: 'E4',
        values: { kwh, night: kwh * night, evening: kwh * evening },
        ...common,
      },
    ]
  const price = { day, evening, night }[charging ?? 'night']
  const cost = kwh * price
  const month = bill.monthCost && (bill.monthCost / daysIn(bill)) * monthDays
  const share = month && month > 0 ? cost / month : undefined
  return [
    {
      id: 'E1',
      values: {
        kwh,
        cost,
        price,
        ...(share !== undefined && share < 1 && { share }),
      },
      ...common,
    },
  ]
}
