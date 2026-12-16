import type { Home } from '../../shared/contracts/bill.ts'

const number = (value?: string) =>
  value ? Number(value.replaceAll(',', '')) : undefined
function monthOf(date?: string) {
  if (!date) return
  const [month, , year] = date.split('/')
  return year && month
    ? year.padStart(4, '20') + '-' + month.padStart(2, '0')
    : undefined
}
// SCE lists delivery and community generation separately, sometimes on different pages.
function seasonalRates(text: string) {
  const delivery = new Map<string, number>()
  const rates: NonNullable<Home['energyRates']> = []
  let season = ''
  for (const line of text.matchAll(
    /Energy-(Summer|Winter)|(Super off|On|Mid|Off) peak -?[\d,.]+ kWh x \$(\d+\.\d+)/gi,
  )) {
    if (line[1]) season = line[1].toLowerCase()
    else if (season)
      delivery.set(season + ' ' + line[2]!.toLowerCase(), Number(line[3]))
  }
  for (const line of text.matchAll(
    /Generation - (On-Peak|Mid-Peak|Off-Peak|Super OfPk) - (Summer|Winter) -?[\d,.]+ kWh @ \$?(\d+\.\d+)/gi,
  )) {
    const band = line[1]!
      .toLowerCase()
      .replace('-peak', '')
      .replace('super ofpk', 'super off')
    const price = delivery.get(line[2]!.toLowerCase() + ' ' + band)
    if (price !== undefined)
      rates.push({
        season: line[2]!,
        period: band + ' peak',
        delivery: price,
        generation: Number(line[3]),
      })
  }
  return rates
}
export function parseBill(raw: string): Partial<Home> {
  const t = raw.replace(/\s+/g, ' ')
  const address = t.match(
    /service address[: ]+(\d{1,6}\s+[\w .#,-]{3,85}?,?\s+[A-Z]{2}\s+(\d{5}))\b/i,
  )
  const period = t.match(
    /billing period:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})\s*(?:to|-)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i,
  )
  const rate = t.match(/(?:your rate|rate plan):\s*([\w-]+)/i)?.[1] ?? ''
  const cost = number(
    t.match(
      /(?:amount due|total due|total amount due|total bill)\s*:?\s*\$\s*([\d,]+\.\d{2})/i,
    )?.[1],
  )
  const net = number(
    t.match(
      /(?:net kwh|total electricity usage this month in kwh)\s*:?\s*(-?[\d,]+)/i,
    )?.[1],
  )
  const purchases = number(
    t.match(
      /\b(?:grid purchases|(?:electricity|energy|power|kwh) (?:purchased|imported|delivered)(?: from (?:the )?grid)?|(?:imported|purchased) (?:electricity|energy)|(?:purchased|imported) from (?:the )?grid|total imports|grid imports|imported|purchased)\s*(?:\(kwh\)|kwh)?\s*[:=]?\s*(\d[\d,]*(?:\.\d+)?)\s*kwh\b/i,
    )?.[1] ??
      t.match(
        /\b(?:grid purchases|electricity purchased|electricity imported|grid imports|imported|purchased|total imports)\s*\(?kwh\)?\s*[:=]?\s*(\d[\d,]*(?:\.\d+)?)\b/i,
      )?.[1],
  )
  const rows = [
    ...t.matchAll(
      /\b(super off|off|on|mid) peak (\d[\d,]*) (-?[\d,]+) (-?[\d,]+)/gi,
    ),
  ]
  const sum = (index: number, peakOnly = false) =>
    rows.reduce(
      (total, row) =>
        total +
        (peakOnly && !/^(mid|on)$/i.test(row[1]!) ? 0 : number(row[index])!),
      0,
    )
  const valid = rows.length > 0 && net !== undefined && sum(2) + sum(3) === net
  const totals = new Map<
    string,
    { label: string; imports: number; exports: number }
  >()
  if (valid)
    for (const row of rows) {
      const label = row[1]!.toLowerCase() + ' peak'
      const total = totals.get(label) ?? { label, imports: 0, exports: 0 }
      total.imports += number(row[2])!
      total.exports -= number(row[3])!
      totals.set(label, total)
    }
  const history: Home['history'] = []
  let previous = 0
  if (/year-to-date kwh/i.test(t)) {
    for (const row of t.matchAll(
      /\d{2}\/\d{2}\/\d{4} - (\d{2}\/\d{2}\/\d{4}) (?:-?\$?[\d,]+\.\d{2} ){4}(-?[\d,]+)/g,
    )) {
      const current = number(row[2])!
      history.push({ month: monthOf(row[1])!, kwh: current - previous })
      previous = current
    }
  }
  return {
    address: address?.[1] ?? '',
    zip:
      address?.[2] ??
      t.match(/(?:service zip|zip code):?\s*(\d{5})/i)?.[1] ??
      '',
    provider: /Southern California Edison|\(SCE\)/i.test(t)
      ? 'Southern California Edison'
      : (t.match(
          /(?:utility provider|electric company):\s*([\w .&-]+?)(?= billing period| service address| rate plan|$)/i,
        )?.[1] ?? ''),
    period: period ? period[1] + ' – ' + period[2] : '',
    month: monthOf(period?.[2]),
    due: t.match(/due by (\d+\/\d+\/\d+)/i)?.[1] ?? '',
    rate,
    cost,
    net,
    energyRates: seasonalRates(t),
    periods: [...totals.values()],
    history,
    kwh: valid
      ? sum(2)
      : (purchases ??
        number(
          t.match(
            /(?:total usage|electricity used|total consumption)\s*:?\s*([\d,]+(?:\.\d+)?)\s*kwh/i,
          )?.[1],
        )),
    exports: valid
      ? -sum(3)
      : number(
          t.match(/(?:exported|sent to grid)\s*:?\s*([\d,.]+)\s*kwh/i)?.[1],
        ),
    generation: number(
      t.match(
        /(?:solar production|solar generated)\s*:?\s*([\d,.]+)\s*kwh/i,
      )?.[1],
    ),
    peak: valid && /4-9PM/i.test(rate) ? sum(2, true) : undefined,
    peakWindow: /4-9PM/i.test(rate) ? '4–9 pm' : '',
  }
}
