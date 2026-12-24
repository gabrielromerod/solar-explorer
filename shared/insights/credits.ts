import type { Insight, Note } from '../contracts/analysis.ts'
import type { BillReading } from '../contracts/bill.ts'
import type { HomeAnswers, SolarProgram } from '../contracts/home.ts'
import type { Production, RoofPlane } from '../contracts/production.ts'
import { panel } from '../rates/assumptions.ts'
import {
  exportCredits,
  netMeteringYears,
  nonbypassable,
  touSource,
  yearlySurplus,
} from '../rates/sce.ts'
import { exportValue, mainSeason, priceNotes, pricesOn } from './home.ts'
import { billOutput, describeRoof, roofNote } from './solar.ts'
import { billSource } from './why.ts'

export const pvwatts = {
  label: 'PVWatts, National Laboratory of the Rockies',
  url: 'https://pvwatts.nlr.gov/',
  checkedDate: '2026-12-16',
} as const

const rulesLast = netMeteringYears.value

/** Credits printed for the periods where a home sent more than it bought. */
export const printedCredits = ({ periods }: BillReading) =>
  periods.flatMap(({ season, period, net, netCredits }) =>
    netCredits && net !== undefined && net < 0
      ? [
          {
            ...netCredits,
            season,
            period,
            kwh: -net,
            total: netCredits.delivery + netCredits.generation,
          },
        ]
      : [],
  )

/** What each kWh sent to SCE is worth, and for how long. */
export function creditRules(
  bill: BillReading,
  program: SolarProgram | null,
  { approval }: HomeAnswers,
): Insight[] {
  const version = program?.version ?? 'nem2'
  const assumed: Note[] =
    !program || program.decidedBy === 'assumed' ? ['nem2-assumed'] : []
  const season = mainSeason(bill)
  const prices = pricesOn(bill, season)
  const found: Insight[] = []
  if (prices)
    found.push({
      id: version === 'solar-billing' ? 'N2' : 'N1',
      values: {
        sent: exportValue(version, prices, season),
        bought: prices.peak,
      },
      labels: { season, version },
      notes: [...assumed, ...priceNotes(bill, prices)],
      estimated: version === 'solar-billing' || !prices.printed,
      sources: [
        prices.printed ? billSource : touSource,
        ...(version === 'solar-billing'
          ? [exportCredits.source]
          : version === 'nem2'
            ? [nonbypassable.source]
            : []),
      ],
    })
  if (version === 'solar-billing') return found
  if (bill.yearToDateNet !== undefined && bill.yearToDateNet < 0)
    found.push({
      id: 'N3',
      values: {
        kwh: -bill.yearToDateNet,
        price: yearlySurplus.value,
        worth: -bill.yearToDateNet * yearlySurplus.value,
      },
      notes: assumed,
      estimated: false,
      sources: [billSource, yearlySurplus.source],
    })
  const years: Insight['values'] =
    approval.approved === 'before-2017'
      ? { latest: 2017 + rulesLast }
      : approval.approved === '2017-2023'
        ? { earliest: 2017 + rulesLast, latest: 2023 + rulesLast }
        : {}
  found.push({
    id: 'N4',
    values: { years: rulesLast, ...years },
    notes: assumed,
    estimated: true,
    sources: [netMeteringYears.source],
  })
  return found
}

/** Whether the panels do what they should, next to what the bill shows. */
export function solarRules(
  bill: BillReading,
  { panelEstimate }: HomeAnswers,
  production: Production | undefined,
  planes?: RoofPlane[],
): Insight[] {
  const { exports } = bill
  if (!production || !panelEstimate?.count || exports === undefined) return []
  const made = billOutput(bill, panelEstimate.count, production)
  return [
    {
      id: exports > made ? 'S2' : 'S1',
      values: {
        made,
        sent: exports,
        ...(exports <= made && { used: made - exports }),
        panels: panelEstimate.count,
      },
      ...(planes && { labels: { roof: describeRoof(planes) } }),
      notes: [
        roofNote(planes),
        ...(panelEstimate.status === 'estimated'
          ? (['panels-estimated'] as const)
          : []),
      ],
      estimated: true,
      sources: [billSource, pvwatts, panel.source],
    },
  ]
}
