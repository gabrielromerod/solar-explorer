import {
  billReading,
  type BillPeriod,
  type BillReading,
  type PlanId,
  type Season,
} from '../../shared/contracts/reading.ts'
import { seasonOf } from '../../shared/insights/prices.ts'
import { summarizeCharges, toNumber } from './charges.ts'

/** Turns 07/31/26 into 2026-07-31. */
function isoDate(text?: string) {
  const [month, day, year] = text?.split('/') ?? []
  return month && day && year
    ? [
        year.padStart(4, '20'),
        month.padStart(2, '0'),
        day.padStart(2, '0'),
      ].join('-')
    : undefined
}

/** SCE leaves out a hyphen, and community providers use their own codes. */
export function planOf(printed: string): PlanId | undefined {
  const name = printed
    .toUpperCase()
    .replace(/\(SCE\)/, '')
    .trim()
  if (/4-?9 ?PM|^TD49/.test(name)) return 'TOU-D-4-9PM'
  if (/5-?8 ?PM|^TD58/.test(name)) return 'TOU-D-5-8PM'
  if (/PRIME/.test(name)) return 'TOU-D-PRIME'
  if (/^(D|DOMESTIC)(-(CARE|FERA))?$/.test(name)) return 'D'
}

/** The season of a bill, or undefined when it covers parts of both. */
function onlySeason(startsOn: string, endsOn: string): Season | undefined {
  const season = (date: string) => seasonOf(Number(date.slice(5, 7)))
  return season(startsOn) === season(endsOn) ? season(startsOn) : undefined
}

const money = /\s*:?\s*(-?)\s?\$\s?([\d,]+\.\d{2})(?!\d)/.source
function amountAfter(text: string, label: string) {
  const match = text.match(new RegExp(label + money, 'i'))
  return match ? (match[1] ? -1 : 1) * toNumber(match[2]!) : undefined
}
function numberAfter(text: string, label: string) {
  const value = text.match(
    new RegExp(label + '\\s*:?\\s*(-?[\\d,]+(?:\\.\\d+)?)', 'i'),
  )?.[1]
  return value ? toNumber(value) : undefined
}

function otherAmounts(text: string): BillReading['otherAmounts'] {
  const found: BillReading['otherAmounts'] = []
  const past = amountAfter(text, '\\bbalance forward')
  if (past) found.push({ kind: 'past-balance', amount: past })
  const settlement = amountAfter(
    text,
    '\\bsettlement (?:amount|charges?|balance|total|credits?)\\b(?: due)?',
  )
  if (
    settlement !== undefined ||
    /\bthis is your (?:annual |yearly |12-month )?settlement (?:bill|statement)\b/i.test(
      text,
    )
  )
    found.push({
      kind: 'settlement',
      ...(settlement !== undefined && { amount: settlement }),
    })
  const adjustment = amountAfter(text, '\\badjustments?')
  if (adjustment) found.push({ kind: 'adjustment', amount: adjustment })
  return found
}

/** Reads the older table that lists bought, sent and net kWh by period. */
function addTable(
  text: string,
  net: number | undefined,
  periods: BillPeriod[],
) {
  const rows = [
    ...text.matchAll(
      /\b(super off|off|on|mid) peak (\d[\d,]*) (-?[\d,]+) (-?[\d,]+)(?! ?kWh)/gi,
    ),
  ].map(([, name, imports, exports, total]) => ({
    period: name!.toLowerCase().replace(' ', '-') + '-peak',
    imports: toNumber(imports!),
    exports: -toNumber(exports!),
    net: toNumber(total!),
  }))
  const total = (key: 'imports' | 'exports') =>
    rows.reduce((sum, row) => sum + row[key], 0)
  if (
    !rows.length ||
    net === undefined ||
    total('imports') - total('exports') !== net
  )
    return undefined
  for (const period of periods) {
    const same = rows.filter(
      (row) => row.period === period.period && row.net === period.net,
    )
    // Two seasons can repeat a period, so the row must match its own charge.
    if (same.length === 1)
      Object.assign(period, {
        imports: same[0]!.imports,
        exports: same[0]!.exports,
      })
  }
  return { imports: total('imports'), exports: total('exports') }
}

/** Turns the yearly table of running totals into monthly use. */
function readHistory(text: string): BillReading['history'] {
  if (!/year-to-date kwh/i.test(text)) return []
  let previous = 0
  return [
    ...text.matchAll(
      /\d{2}\/\d{2}\/\d{4} - (\d{2}\/\d{2}\/\d{4}) (?:-?\$?[\d,]+\.\d{2} ){4}(-?[\d,]+)/g,
    ),
  ].map(([, end, running]) => {
    const current = toNumber(running!)
    const net = current - previous
    previous = current
    return { month: isoDate(end)!.slice(0, 7), net }
  })
}

function communityProvider(text: string) {
  const named = text.match(
    /\bsupply\/generation\s+(.{3,60}?)\s+supplies your electricity/i,
  )?.[1]
  if (named) return named
  return /\bCCA cost responsibility surcharge\b|\bsub-?total of \w+ generation charges\b/i.test(
    text,
  )
    ? 'Your community power provider'
    : undefined
}

/** Reads an SCE bill, or returns null when it has no billing period. */
export function parseBill(raw: string): BillReading | null {
  const text = raw.replace(/\s+/g, ' ')
  const dates = text.match(
    /billing period:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})\s*(?:to|-)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  )
  const startsOn = isoDate(dates?.[1])
  const endsOn = isoDate(dates?.[2])
  if (!startsOn || !endsOn) return null

  const address = text.match(
    /(?:service address:?|service account:?\s+8(?:\s?\d){9})\s+(\d{1,6}\s+[\w .#,'/-]{3,85}?,?\s+CA\s+(\d{5}))\b/i,
  )
  const printedPlan = text.match(/\byour rate:\s*([\w-]+)/i)?.[1] ?? ''
  const community = communityProvider(text)
  const { periods, cost, ...prices } = summarizeCharges(text, {
    community: community !== undefined,
    season: onlySeason(startsOn, endsOn),
  })

  const used = numberAfter(text, 'electricity you used this month in kwh')
  const sent = numberAfter(text, 'electricity you exported this month in kwh')
  const charged = periods.reduce((sum, period) => sum + period.net!, 0)
  const printedNet = numberAfter(
    text,
    '(?:\\bnet kwh|total electricity usage this month in kwh)',
  )
  const net = printedNet ?? (periods.length ? charged : undefined)
  const table = addTable(text, net, periods)

  const billingPlan =
    prices.exportCredit !== undefined ||
    /\bsolar billing plan (?:\(SBP\) )?month:? \d/i.test(text)
  const netMetering =
    /\bdetails of your tracked charges\b/i.test(text) ||
    prices.nonbypassable !== undefined ||
    Boolean(table?.exports)
  const solar = billingPlan || netMetering || Boolean(sent)

  // Without net metering, every charged kWh was bought from SCE.
  if (!netMetering)
    for (const period of periods) {
      period.imports = period.net
      delete period.net
    }
  const imports =
    used ??
    table?.imports ??
    (netMetering || !periods.length ? undefined : charged)
  const addsUp =
    netMetering || !periods.length || Math.abs(imports! - charged) <= 2
  const careDiscount = amountAfter(text, '\\b(?:CARE|FERA) discount')
  const tracked = amountAfter(text, '\\benergy charge total')
  const trustedCost =
    addsUp && cost !== undefined ? cost + (careDiscount ?? 0) : undefined

  const lastYear = numberAfter(text, '\\blast year')
  const thisYear = numberAfter(text, '\\bthis year')
  const reading = billReading.safeParse({
    issuer: 'SCE',
    startsOn,
    endsOn,
    dueOn: isoDate(text.match(/\bdue by (\d+\/\d+\/\d+)/i)?.[1]),
    address: address?.[1],
    zip: address?.[2],
    plan: planOf(printedPlan),
    discounted: /-(?:CARE|FERA)\b/i.test(printedPlan) || Boolean(careDiscount),
    community,
    ...(addsUp && { imports }),
    exports: sent ?? table?.exports,
    net: netMetering ? net : undefined,
    periods: addsUp
      ? periods
      : periods.map(({ imports: _imports, ...period }) => period),
    amountDue: amountAfter(text, '\\bamount due'),
    monthCost: trustedCost === undefined ? undefined : roundCents(trustedCost),
    otherAmounts: otherAmounts(text),
    dailyCharge: numberAfter(
      text,
      '\\b(?:base services|basic) charge \\d+ days x \\$',
    ),
    ...prices,
    solar,
    program: billingPlan
      ? 'solar-billing'
      : prices.nonbypassable !== undefined
        ? 'nem2'
        : undefined,
    yearToDateNet: numberAfter(text, '\\byour year-to-date kwh'),
    dailyUse:
      lastYear !== undefined && thisYear !== undefined
        ? { lastYear, thisYear }
        : undefined,
    history: readHistory(text),
  })
  if (!reading.success) return null
  // SCE prints its own total on solar bills. A different one means a lost line.
  const ownTotal = reading.data.monthCost
  if (
    tracked !== undefined &&
    ownTotal !== undefined &&
    prices.nonbypassable === undefined &&
    Math.abs(ownTotal - tracked) > 0.05
  )
    delete reading.data.monthCost
  return reading.data
}

const roundCents = (value: number) => Math.round(value * 100) / 100
