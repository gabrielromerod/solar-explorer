import type { Insight, Note } from '../contracts/analysis.ts'
import { loads, planning } from '../rates/assumptions.ts'

/** Whole dollars, such as "$1,240". */
export const dollars = (value: number) =>
  '$' + Math.round(Math.abs(value)).toLocaleString('en-US')
export const cents = (price: number) => (price * 100).toFixed(1) + '¢'
const percent = (share: number) => Math.round(Math.abs(share) * 100) + '%'
const kwh = (value: number) =>
  Math.round(value).toLocaleString('en-US') + ' kWh'
const kilowatts = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' kW'
/** "$12–$24", or "about $12" when both ends round to the same. */
export const between = ({ low, high }: { low: number; high: number }) =>
  Math.round(low) === Math.round(high)
    ? 'about ' + dollars(low)
    : `${dollars(low)}–${dollars(high)}`

const monthName = (month: string) =>
  new Date(month + '-01').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** Long estimates are only good to about a hundred dollars. */
const rough = (value: number) =>
  Math.abs(value) < 1000 ? value : Math.round(value / 100) * 100

/** "$160 ahead", "$40 behind" or a range from one to the other. */
export function standing(range: { low: number; high: number }) {
  const low = rough(range.low)
  const high = rough(range.high)
  const side = (value: number) => (Math.round(value) < 0 ? 'behind' : 'ahead')
  if (side(low) !== side(high))
    return `${dollars(low)} behind to ${dollars(high)} ahead`
  const [small, large] = side(low) === 'behind' ? [high, low] : [low, high]
  return Math.round(small) === Math.round(large)
    ? `${dollars(small)} ${side(low)}`
    : `${dollars(small)} to ${dollars(large)} ${side(low)}`
}

export const noteText: Record<Note, string> = {
  'nem2-assumed': 'Assuming NEM 2, because we don’t know your credit rules.',
  'usual-miles': `Using ${loads.car.milesPerYear.toLocaleString('en-US')} miles a year, because you didn’t give your own.`,
  'night-charging-assumed': 'Assuming you charge after 9 pm.',
  'sce-prices': 'Using SCE’s price list where your bill doesn’t print a price.',
  'before-discount': 'Before your CARE or FERA discount.',
  'one-season':
    'Estimated from one season. A bill from the other half of the year improves it.',
  'year-unknown':
    'Your bill doesn’t show a full year, so credits could be worth less.',
  'panels-estimated': 'Using an estimated panel count you haven’t confirmed.',
  'example-size': 'Using an example size, because we don’t know your panels.',
  'roof-assumed': `Assuming a south-facing roof at ${planning.usualRoof.tilt}°, because we have no data for yours.`,
  'roof-measured':
    'Using the slope and direction of your roof from the Google Solar API.',
}

const otherKinds: Record<string, string> = {
  settlement: 'your yearly solar settlement',
  adjustment: 'an adjustment',
  'past-balance': 'a past balance',
}

type Words = {
  /** A few words for a list. */
  title: string
  text: string
  /** The math behind it, one line each. */
  how: string[]
}

const shift =
  'A saving is the electricity moved, times the price difference. Appliances vary by ±15%.'
const limited = (limit = 1) =>
  limit < 1
    ? [
        `Your bill shows less evening use than these habits add up to, so we count only ${percent(limit)} of it.`,
      ]
    : []

/** Turns a rule's numbers into words. Rounding happens only here. */
export function wordsFor({
  id,
  values,
  range = { low: 0, high: 0 },
  labels = {},
}: Insight): Words {
  const value = (name: string) => values[name] ?? 0
  const weekdays = labels.season === 'summer' ? ' on weekdays' : ''
  const amonth = between(range) + ' a month'
  switch (id) {
    case 'W1':
      return {
        title: 'Why it went up',
        text:
          `Using ${Math.round(-value('kwh'))} fewer kWh saved you ${dollars(value('use'))}.` +
          ` Using more of it in expensive hours ${value('timing') < 0 ? 'saved' : 'cost'} you ${dollars(value('timing'))}.` +
          ` ${value('price') < 0 ? 'Lower prices saved' : 'Higher prices added'} ${dollars(value('price'))}.`.replace(
            'Higher prices added $0.',
            'Prices didn’t change it.',
          ),
        how: [
          'Use: the change in kWh, times the old average price.',
          'Timing: the new kWh, times the change in each period’s share and its old price.',
          'Price: the new kWh in each period, times the change in its price.',
          `Together they equal the ${dollars(value('total'))} change in energy charges, before fees and credits.`,
        ],
      }
    case 'W2':
      return {
        title: 'Evening use costs more',
        text: `${percent(value('kwh'))} of your electricity was used in SCE’s most expensive hours${weekdays}, but it made up ${percent(value('cost'))} of your energy cost.`,
        how: [
          'kWh and cost in the most expensive period, divided by the totals on the bill.',
          `Those hours are ${percent(value('flat'))} of the time in this bill.`,
        ],
      }
    case 'W3': {
      const summer = labels.season === 'summer'
      return {
        title: summer ? 'Summer prices' : 'Winter prices',
        text: `${summer ? 'Summer prices started on June 1.' : 'Winter prices started on October 1.'} The same evening use now costs about ${dollars(value('difference'))} ${value('difference') < 0 ? 'less' : 'more'} a month.`,
        how: [
          `${kwh(value('kwh'))} a month at the top price, times the change from ${cents(value('before'))} to ${cents(value('after'))}.`,
        ],
      }
    }
    case 'W4': {
      const kinds = (labels.kinds ?? '')
        .split(',')
        .map((kind) => otherKinds[kind])
        .filter(Boolean)
        .join(' and ')
      return values.amount === undefined
        ? {
            title: 'More than one month',
            text: `This total covers more than one month. It includes ${kinds}.`,
            how: [
              'The bill names it, but we couldn’t read the amount, so we show none.',
            ],
          }
        : {
            title: 'Not from this month',
            text:
              value('amount') < 0
                ? `${dollars(value('amount'))} was taken off this bill for ${kinds}.`
                : `${dollars(value('amount'))} of this bill isn’t from this month. It comes from ${kinds}.`,
            how: ['The sum of those lines on your bill.'],
          }
    }
    case 'W5': {
      const less = value('change') < 0
      if (labels.measure === 'net')
        return {
          title: less ? 'You bought less' : 'You bought more',
          text: `What you bought minus what you sent was ${percent(value('change'))} ${less ? 'lower' : 'higher'} per day than this time last year.`,
          how: [
            `${value('thisYear')} kWh a day this year and ${value('lastYear')} last year.`,
          ],
        }
      return {
        title: less ? 'You used less' : 'You used more',
        text: `You used ${percent(value('change'))} ${less ? 'less' : 'more'} per day than this time last year${less ? ', so your habits aren’t what raised this bill' : ''}.`,
        how: [
          `${value('thisYear')} kWh a day this year and ${value('lastYear')} last year.`,
        ],
      }
    }
    case 'N1':
      return {
        title: 'What a solar kWh earns',
        text: `Each kWh you send at noon earns about ${cents(value('sent'))}. Each kWh you buy at 6 pm costs ${cents(value('bought'))}.`,
        how: [
          labels.version === 'nem2'
            ? 'NEM 2 credits the noon price minus 1.164¢ in charges that credits can’t cover.'
            : 'NEM 1 credits the full noon price.',
        ],
      }
    case 'N2':
      return {
        title: 'Use your solar at home',
        text: `SCE pays about ${cents(value('sent'))} for a kWh you send at noon and charges ${cents(value('bought'))} at 6 pm. Use your solar at home first.`,
        how: ['The noon value is SCE’s published average for this season.'],
      }
    case 'N3':
      return {
        title: 'You made more than you used',
        text: `You’ve sent ${kwh(value('kwh'))} more than you bought so far this year. SCE pays about ${cents(value('price'))} for each extra kWh at the end, so extra panels add little.`,
        how: [
          `Your year-to-date kWh, times the yearly surplus payment. Today that is ${dollars(value('worth'))}.`,
        ],
      }
    case 'N4':
      return {
        title: 'How long your rules last',
        text:
          values.latest === undefined
            ? 'Your credit rules last 20 years from your solar approval, even if you sell the home.'
            : values.earliest === undefined
              ? `Your credit rules end by ${value('latest')}. They last 20 years from approval, even if you sell the home.`
              : `Your credit rules end between ${value('earliest')} and ${value('latest')}, even if you sell the home.`,
        how: ['The approval date you gave, plus 20 years.'],
      }
    case 'A1':
      return {
        title: 'Cool the house before 4 pm',
        text: `Cool the house a few degrees more than usual before 4 pm, while your panels are producing. Then set 78°F until 9. That could save ${amonth}.`,
        how: [
          `1 to 2 hours × ${value('kilowatts')} kW × ${Math.round(value('days'))} days × ${cents(value('gain'))}, the top price minus your solar credit.`,
          ...limited(values.limit),
        ],
      }
    case 'A2':
      return {
        title: 'Cool the house before 4 pm',
        text: `Cool the house before 4 pm, then set 78°F until 9. That could save ${amonth}.`,
        how: [
          `1 to 2 hours × ${value('kilowatts')} kW × ${Math.round(value('days'))} days × ${cents(value('gain'))}, the top price minus the lowest.`,
          ...limited(values.limit),
        ],
      }
    case 'L1':
      return {
        title: 'Dry clothes before 4 or after 9 pm',
        text: `Dry clothes before 4 pm or after 9 pm. ${value('count')} ${value('count') === 1 ? 'load' : 'loads'} a week would save ${amonth}.`,
        how: [
          `${kwh(value('kwh'))} a month in the top-price hours × ${cents(value('gain'))}.`,
          shift,
          ...limited(values.limit),
        ],
      }
    case 'L2':
      return {
        title: 'Start the dishwasher after 9 pm',
        text: `Start the dishwasher after 9 pm to save ${amonth}.`,
        how: [
          `${kwh(value('kwh'))} a month in the top-price hours × ${cents(value('gain'))}.`,
          shift,
          ...limited(values.limit),
        ],
      }
    case 'L3':
      return {
        title: 'Move one in ten evening kWh',
        text: `Moving one in ten evening kWh would save ${amonth}.`,
        how: [`${kwh(value('kwh'))} a month × ${cents(value('gain'))}.`],
      }
    case 'E1':
      return {
        title: 'Your electric car',
        text: `Your EV uses about ${kwh(value('kwh'))} a month. That’s roughly ${dollars(value('cost'))}${values.share === undefined ? '' : `, or ${percent(value('share'))} of this bill`}.`,
        how: [
          `Miles a month × ${loads.car.kwhPerMile} kWh a mile × ${cents(value('price'))}.`,
        ],
      }
    case 'E2':
      return {
        title: 'Charge the car at midday',
        text: `Charge between 10 am and 3 pm, while your panels are producing, to save ${amonth}.`,
        how: [
          `${kwh(value('kwh'))} a month × (${cents(value('now'))} now − ${cents(value('credit'))}, the solar credit you would give up).`,
          shift,
          ...limited(values.limit),
        ],
      }
    case 'E3':
      return {
        title: 'Charge the car after 9 pm',
        text:
          `Charge after 9 pm to save ${amonth}.` +
          (value('day') < value('night')
            ? ' In winter, 8 am to 4 pm is cheaper still.'
            : ''),
        how: [
          `${kwh(value('kwh'))} a month × (${cents(value('now'))} now − ${cents(value('night'))} after 9 pm).`,
          shift,
          ...limited(values.limit),
        ],
      }
    case 'E4':
      return {
        title: 'What an electric car adds',
        text:
          Math.round(value('night')) === Math.round(value('evening'))
            ? `An EV would add about ${dollars(value('night'))} a month.`
            : `An EV would add about ${dollars(value('night'))} a month if you charge after 9 pm, or ${dollars(value('evening'))} from 4 to 9 pm.`,
        how: [
          `${kwh(value('kwh'))} a month at ${loads.car.kwhPerMile} kWh a mile, times the price at each time.`,
        ],
      }
    case 'S1':
      return {
        title: 'Where your solar went',
        text: `Your panels made about ${kwh(value('made'))}. Your home used ${kwh(value('used'))} right away, so SCE only saw the ${kwh(value('sent'))} you sent.`,
        how: [
          `PVWatts’ typical weather for these dates × ${value('panels')} panels of 400 W, minus the exports on your bill.`,
          ...(labels.roof ? [`Your panels’ roof: ${labels.roof}.`] : []),
        ],
      }
    case 'S2':
      return {
        title: 'Check your panel count',
        text: `Your bill shows more solar than our estimate. Check the panel count.`,
        how: [
          `${kwh(value('sent'))} sent, and ${kwh(value('made'))} estimated for ${value('panels')} panels.`,
        ],
      }
    case 'B1':
      return {
        title: 'A battery',
        text: `Paid in cash, a battery would leave you ${standing(range)} after ${value('years')} years.`,
        how: [
          `It would save about ${dollars(value('firstYear'))} in the first year and cost ${dollars(value('price'))}.`,
          'Saving: evening kWh covered × the evening price, minus the cost of charging with 15% lost. It shrinks 2% a year with wear.',
          `Prices follow the CPUC forecast to 2029, then rise ${planning.priceGrowthAfter2029.map(percent).join(' to ')} a year.`,
        ],
      }
    case 'U1':
      return {
        title: 'Solar panels',
        text:
          `Panels could save about ${dollars(value('firstYear'))} a year.` +
          (values.withBattery === undefined
            ? ''
            : ` With a battery, about ${dollars(value('withBattery'))}.`),
        how: [
          `${value('panels')} panels, sized to a year of your use. Price: ${dollars(value('price'))} at $3.30 a watt.`,
          'Solar you use is worth TOU-D-PRIME’s price for that hour. The rest earns SCE’s average export credit.',
        ],
      }
    case 'U2':
      return {
        title: 'More panels',
        text: `Adding ${kilowatts(value('kilowatts'))} would leave you ${standing(range)} after ${value('years')} years if you pay cash. Confirm with SCE before signing.`,
        how: [
          `It would earn about ${dollars(value('firstYear'))} in the first year and cost ${dollars(value('price'))}.`,
          'Your panels already cover your days, so each added kWh counts as sent to SCE.',
          'On net metering, adding more than 1 kW or 10% can end your credit rules.',
        ],
      }
    case 'U3':
      return {
        title: 'Panels and a battery',
        text: `Panels and a battery together would leave you ${standing(range)} after ${value('years')} years. The ${labels.most === 'panels' ? 'panels do' : 'battery does'} most of the work.`,
        how: [
          'Both savings and both prices are added, then compared the same way.',
        ],
      }
    case 'R1':
      return {
        title: 'What’s ahead',
        text: `${value('car') ? 'With the car you plan, the same use' : 'If you change nothing, the same use'} could cost about ${dollars(value('later'))} a month in 2029.`,
        how: [
          `${dollars(value('now'))} a month now × the CPUC’s forecast of SCE’s average price.`,
          ...(value('car')
            ? [`It includes ${dollars(value('car'))} for the car you plan.`]
            : []),
        ],
      }
    case 'R2':
      return {
        title: 'SCE’s average price',
        text: 'SCE’s average price nearly doubled between 2018 and 2025. It has been about flat since 2023.',
        how: [
          `${cents(value('before'))} in 2018 and ${cents(value('after'))} in 2025, for homes.`,
        ],
      }
    case 'R3':
      return {
        title: 'Your own prices',
        text:
          cents(value('before')) === cents(value('after'))
            ? `Your peak price stayed at ${cents(value('after'))} per kWh between ${monthName(labels.from!)} and ${monthName(labels.to!)}.`
            : `Your peak price went from ${cents(value('before'))} to ${cents(value('after'))} per kWh between ${monthName(labels.from!)} and ${monthName(labels.to!)}.`,
        how: [
          `The top ${labels.season} price on your oldest and newest saved bills.`,
        ],
      }
  }
}
