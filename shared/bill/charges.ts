import type { BillPeriod, RatePeriod, Season } from '../contracts/bill.ts'

export const toNumber = (text: string) => Number(text.replaceAll(',', ''))
const signed = (sign: string | undefined, text: string) =>
  (sign ? -1 : 1) * toNumber(text)

type Side = 'delivery' | 'generation'

/** One printed line: a quantity, its price and what it came to. */
type Charge = {
  kind: 'energy' | 'baseline' | 'export' | 'flat' | 'nonbypassable'
  /** Lines with the same label are one charge, such as before and after June. */
  label: string
  kwh: number
  price: number
  amount: number
  inferredAmount?: boolean
  season?: Season
  period?: RatePeriod
  side: Side
}

const row =
  /(-?[\d,]+(?:\.\d+)?) kWh x (-?)\s?\$([\d.]+)\s+(-?)\s?\$([\d,]+\.\d{2})/gi
const periodName =
  /\b(super off|on|mid|off)[ -]peak$|\btier ([12])\b[^$]{0,40}$/i

function periodOf(label: string): RatePeriod | undefined {
  const [, peak, tier] = label.match(periodName) ?? []
  if (tier) return tier === '1' ? 'tier-1' : 'tier-2'
  return peak
    ? ((peak.toLowerCase().replace(' ', '-') + '-peak') as RatePeriod)
    : undefined
}

/** The last heading in a piece of text, or undefined. */
function lastHeading<T>(text: string, headings: [RegExp, T][]): T | undefined {
  let found: T | undefined
  let position = -1
  for (const [heading, value] of headings) {
    const at = [...text.matchAll(heading)].at(-1)?.index ?? -1
    if (at > position) {
      position = at
      found = value
    }
  }
  return found
}

/**
 * Reads the lines priced by kWh. Each belongs to the headings printed above it.
 * Solar bills can list a line twice, as due now and as tracked for the year, so
 * a repeated line counts once.
 */
function readCharges(text: string, onlySeason?: Season) {
  const charges = new Map<string, Charge>()
  let sound = true
  let end = 0
  let side: Side = 'delivery'
  let season = onlySeason
  let nonbypassable = false
  for (const match of text.matchAll(row)) {
    const above = text.slice(end, match.index).trim()
    end = match.index + match[0].length
    const heading = lastHeading<'delivery' | 'generation' | 'fees' | 'other'>(
      above,
      [
        [/\bdelivery charges\b/gi, 'delivery'],
        [/\bgeneration charges\b/gi, 'generation'],
        [/\bnonbypassable charges\b/gi, 'fees'],
        [/\bother charges or credits\b/gi, 'other'],
      ],
    )
    if (heading) nonbypassable = heading === 'fees'
    if (heading === 'delivery' || heading === 'generation') side = heading
    season =
      lastHeading<Season>(above, [
        [/\benergy\s?-\s?summer\b/gi, 'summer'],
        [/\benergy\s?-\s?winter\b/gi, 'winter'],
      ]) ?? season

    const name = above.slice(-60)
    if (/\btax$/i.test(name)) continue
    const kwh = toNumber(match[1]!)
    const price = signed(match[2], match[3]!)
    const amount = signed(match[4], match[5]!)
    // Prices are rounded, so a long line can be off by more than a cent.
    if (Math.abs(kwh * price - amount) > 0.02 + Math.abs(kwh) * 0.00001) {
      sound = false
      continue
    }
    const period = periodOf(name)
    const isExport = /\bexport\b[^$]*$/i.test(name)
    const label = period ?? name.split(/[$•·]/).at(-1)!.toLowerCase().trim()
    const charge: Charge = {
      kind: period
        ? 'energy'
        : /\bbaseline credit$/i.test(name)
          ? 'baseline'
          : isExport
            ? 'export'
            : nonbypassable
              ? 'nonbypassable'
              : 'flat',
      label: period ?? label.replace(/^.*[\d%)] /, ''),
      kwh,
      price,
      amount,
      side,
      season,
      period,
    }
    charges.set(
      [period ? side + season : '', charge.label, kwh, price].join('|'),
      charge,
    )
  }
  return { charges: [...charges.values()], sound }
}

const supplyRow =
  /\b(on|mid|off|super of?f?)[ -]?p(?:ea)?k\s?-\s?(summer|winter)\s+(?:(-?[\d,]+(?:\.\d+)?) kWh @ (-?)\$?([\d.]+)\s*)?(?:(-?)\$([\d,]+\.\d{2})(?!\d))?/gi

/** Reads the page where a community power provider lists its own charges. */
function readSupply(text: string, delivery: Charge[]): Charge[] {
  return [...text.matchAll(supplyRow)].flatMap((match) => {
    const [, peak, when, quantity, minus, unit, sign, total] = match
    const season = when!.toLowerCase() as Season
    const period = (
      peak!.toLowerCase().startsWith('super')
        ? 'super-off-peak'
        : peak!.toLowerCase() + '-peak'
    ) as RatePeriod
    const kwh = quantity
      ? toNumber(quantity)
      : delivery
          .filter((line) => line.season === season && line.period === period)
          .reduce((sum, line) => sum + line.kwh, 0)
    const price = unit
      ? signed(minus, unit)
      : total && kwh
        ? signed(sign, total) / kwh
        : undefined
    if (price === undefined) return []
    return {
      kind: 'energy',
      label: period,
      kwh,
      price,
      inferredAmount: !total,
      amount: total ? signed(sign, total) : kwh * price,
      season,
      period,
      side: 'generation',
    }
  })
}

const sum = (lines: Charge[], key: 'kwh' | 'amount') =>
  lines.reduce((total, line) => total + line[key], 0)

/** One price for lines that changed price during the bill. */
function averagePrice(lines: Charge[]) {
  if (lines.length < 2) return lines[0]?.price
  const weight = lines.reduce((total, { kwh }) => total + Math.abs(kwh), 0)
  return weight
    ? lines.reduce(
        (total, { kwh, price }) => total + Math.abs(kwh) * price,
        0,
      ) / weight
    : lines.at(-1)!.price
}

function groupBy<T>(items: T[], keyOf: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.values()]
}

/** Adds up charges that go on every kWh, such as the wildfire fund. */
function perKwh(lines: Charge[]) {
  return lines.length
    ? groupBy(lines, (line) => line.label).reduce(
        (total, group) => total + averagePrice(group)!,
        0,
      )
    : undefined
}

/** Turns the printed charges into prices, use and this month's cost. */
export function summarizeCharges(
  text: string,
  { community, season }: { community: boolean; season?: Season },
) {
  const { charges, sound } = readCharges(text, season)
  if (community)
    charges.push(
      ...readSupply(
        text,
        charges.filter((line) => line.kind === 'energy'),
      ),
    )
  const of = (kind: Charge['kind']) =>
    charges.filter((line) => line.kind === kind)
  const energy = of('energy').filter((line) => line.season)
  const periods = groupBy(energy, (line) => line.season! + line.period!).map(
    (lines): BillPeriod => {
      const side = (name: Side) => lines.filter((line) => line.side === name)
      const delivery = side('delivery')
      const generation = side('generation')
      return {
        season: lines[0]!.season!,
        period: lines[0]!.period!,
        net: sum(delivery.length ? delivery : generation, 'kwh'),
        delivery: averagePrice(delivery),
        generation: averagePrice(generation),
        ...(delivery.length &&
        generation.length &&
        lines.every(
          (line) =>
            line.kwh < 0 &&
            line.amount < 0 &&
            !line.inferredAmount &&
            Math.abs(line.amount - line.kwh * line.price) <=
              0.02 + Math.abs(line.kwh) * 0.00001,
        )
          ? {
              netCredits: {
                delivery: -sum(delivery, 'amount'),
                generation: -sum(generation, 'amount'),
              },
            }
          : {}),
      }
    },
  )
  const exported = of('export')
  const exportedKwh = Math.max(0, ...exported.map((line) => line.kwh))
  const complete =
    sound &&
    periods.length > 0 &&
    periods.every(
      ({ delivery, generation }) =>
        delivery !== undefined && generation !== undefined,
    )
  const baseline = averagePrice(of('baseline'))
  return {
    periods,
    cost: complete ? sum(charges, 'amount') : undefined,
    baselineCredit: baseline === undefined ? undefined : Math.abs(baseline),
    surcharge: perKwh(of('flat')),
    nonbypassable: perKwh(of('nonbypassable')),
    exportCredit: exportedKwh
      ? -sum(exported, 'amount') / exportedKwh
      : undefined,
  }
}
