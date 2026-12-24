import type { Insight } from '../contracts/analysis.ts'
import type { BillReading, RatePeriod } from '../contracts/bill.ts'
import { battery, loan, panel, solarPrice } from '../rates/assumptions.ts'
import {
  exportCredits,
  priceForecast,
  priceHistory,
  touSource,
} from '../rates/sce.ts'
import {
  daysIn,
  monthDays,
  peakOf,
  priceNotes,
  printedPrice,
  seasons,
} from './home.ts'
import type { Upgrade } from './upgrades.ts'
import { billSource } from './why.ts'

/** A month like this one at each year's forecast price. */
export function outlook({ monthCost, ...bill }: BillReading, added = 0) {
  if (monthCost === undefined || monthCost <= 0) return undefined
  const month = (monthCost / daysIn(bill as BillReading)) * monthDays + added
  const prices = Object.entries(priceForecast.dollars)
  return prices.map(([year, price]) => ({
    year: Number(year),
    cost: (month * price) / prices[0]![1],
  }))
}

/** The same price on the oldest and the newest bill of one season. */
function ownPrices(bills: BillReading[]): Insight[] {
  const peaks = (season: (typeof seasons)[number]) =>
    bills.flatMap((bill) => {
      const period: RatePeriod = peakOf(season)
      const row = bill.periods.find(
        (each) => each.season === season && each.period === period,
      )
      const price = row && printedPrice(row, bill)
      return price === undefined
        ? []
        : [{ month: bill.endsOn.slice(0, 7), price }]
    })
  const found = seasons
    .map((season) => ({ season, rows: peaks(season) }))
    .filter(({ rows }) => rows.length > 1)
    .sort((a, b) => b.rows.at(-1)!.month.localeCompare(a.rows.at(-1)!.month))[0]
  if (!found) return []
  const first = found.rows[0]!
  const last = found.rows.at(-1)!
  return [
    {
      id: 'R3',
      values: { before: first.price, after: last.price },
      labels: { from: first.month, to: last.month, season: found.season },
      notes: priceNotes(bills.at(-1)!),
      estimated: false,
      sources: [billSource],
    },
  ]
}

/** What the same use costs later. `car` is the monthly cost of a planned EV. */
export function rateRules(bills: BillReading[], car = 0): Insight[] {
  const bill = bills.at(-1)!
  const found: Insight[] = []
  const later = outlook(bill, car)
  if (later)
    found.push({
      id: 'R1',
      values: { now: later[0]!.cost, later: later.at(-1)!.cost, car },
      estimated: true,
      sources: [billSource, priceForecast.source],
    })
  found.push({
    id: 'R2',
    values: {
      before: priceHistory.dollars[2018],
      after: priceHistory.dollars[2025],
    },
    estimated: false,
    sources: [priceHistory.source],
  })
  return [...found, ...ownPrices(bills)]
}

/** Whether a battery or panels pay off, from the upgrade comparison. */
export function upgradeRules(upgrades: Upgrade[], solar: boolean): Insight[] {
  const of = (id: Upgrade['id']) => upgrades.find((each) => each.id === id)
  const [panels, storage, both] = [of('panels'), of('battery'), of('both')]
  const batterySources = [battery.priceSource, battery.lifeSource]
  const panelSources = [solarPrice.source, panel.source]
  const common = { estimated: true }
  const found: Insight[] = []
  if (storage)
    found.push({
      id: 'B1',
      values: { firstYear: storage.firstYear, price: storage.price, years: 10 },
      range: storage.results[10].cash,
      notes: storage.notes,
      ...common,
      sources: [touSource, ...batterySources, priceForecast.source],
    })
  if (!panels) return found
  const values = {
    kilowatts: panels.kilowatts!,
    panels: panels.panelCount!,
    firstYear: panels.firstYear,
    price: panels.price,
    years: 15,
  }
  if (!solar)
    found.push({
      id: 'U1',
      values: { ...values, ...(both && { withBattery: both.firstYear }) },
      notes: panels.notes,
      ...common,
      sources: [touSource, exportCredits.source, ...panelSources],
    })
  else {
    found.push({
      id: 'U2',
      values,
      range: panels.results[15].cash,
      notes: panels.notes,
      ...common,
      sources: [touSource, ...panelSources, loan.lowSource],
    })
    if (both && storage)
      found.push({
        id: 'U3',
        values: { ...values, price: both.price, firstYear: both.firstYear },
        range: both.results[15].cash,
        labels: {
          most: panels.firstYear >= storage.firstYear ? 'panels' : 'battery',
        },
        notes: both.notes,
        ...common,
        sources: [touSource, ...panelSources, ...batterySources],
      })
  }
  return found
}
