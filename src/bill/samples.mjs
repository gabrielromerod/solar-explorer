// Synthetic bills for tests. None of this comes from a real customer. The
// layouts follow the sample bills SCE publishes at sce.com.
export const address = '24601 Test Ave, Murrieta, CA 92562'

const money = (value) =>
  (value < 0 ? '-' : '') + '$' + Math.abs(value).toFixed(2)
const charge = (label, kwh, price) =>
  `${label} ${kwh.toLocaleString('en-US')} kWh x ${price < 0 ? '-' : ''}$${Math.abs(price).toFixed(5)} ${money(kwh * price)}`

const summer = [
  ['On peak', 0.391, 0.20086],
  ['Mid peak', 0.327, 0.1221],
  ['Off peak', 0.247, 0.0849],
]
const winter = [
  ['Mid peak', 0.332, 0.1749],
  ['Off peak', 0.268, 0.0959],
  ['Super off peak', 0.247, 0.0749],
]

const account = [
  'Your electricity bill',
  'Service account 8000000000 ' + address,
  'Due by 11/02/26',
]
const details = (plan, period, title = 'new') => [
  `Details of your ${title} charges`,
  'Your rate: ' + plan,
  `Billing period: ${period} (30 days)`,
]
const base = ['Base services charge 30 days x $0.79400 $23.82']
const notices = [
  'Make your check payable to Southern California Edison. www.sce.com',
  'Get a discount on your bill every month through the CARE or FERA program.',
  'To view the Solar Billing Plan bill guide, visit sce.com/sbpbill. To view the Net Energy Metering (NEM) bill guide (NEM 1.0 and NEM 2.0), visit sce.com/nembill.',
]

/** Delivery and generation lines for the kWh used in each period. */
function energy(season, rates, use) {
  const rows = (side) =>
    rates.map(([name, ...prices], i) => charge(name, use[i], prices[side]))
  const name = season === summer ? 'Energy-Summer' : 'Energy-Winter'
  const total = use.reduce((sum, kwh) => sum + kwh, 0)
  return {
    delivery: [
      'Delivery charges - Cost to deliver your electricity',
      charge('Baseline credit', Math.min(300, total), -0.091),
      name,
      ...rows(0),
    ],
    generation: [
      'Generation charges - Cost to generate your electricity SCE',
      name,
      ...rows(1),
    ],
    recovery: [
      'Other charges or credits',
      charge('Fixed recovery charge', total, 0.00619),
    ],
    total,
  }
}

const hot = energy(summer, summer, [222, 90, 500])
const cool = energy(winter, winter, [82, -12, 14])
const fire = (kwh) => charge('Wildfire fund charge', kwh, 0.00591)
const october = '09/29/26 to 10/28/26'
const july = '07/01/26 to 07/30/26'

const nemUse = (net) => [
  'Your past and current electricity usage',
  'Total electricity usage this month in kWh ' + net,
  'Mid peak 96 -14 82',
  'Off peak 130 -142 -12',
  'Super off peak 60 -46 14',
  'Your daily average electricity usage (kWh) 2 Years ago: N/A Last year: 8.97 This year: 2.80',
]
const nemTracked = [
  ...details('TOUD-4-9PM', october, 'tracked'),
  ...cool.delivery,
  ...cool.generation,
  ...cool.recovery,
  'Your year-to-date kWh: -240 kWh',
]
const nemBase = [
  ...account,
  'Amount due $41.20',
  ...nemUse(84),
  ...details('TOUD-4-9PM', october),
  ...base,
]

const plain = (plan, extra = []) => [
  ...account,
  'Amount due $331.44',
  'Total electricity you used this month in kWh 812',
  'Your daily average electricity usage (kWh) 2 Years ago: 24.1 Last year: 28.00 This year: 27.06',
  ...details(plan, july),
  ...base,
  ...hot.delivery,
  fire(812),
  ...hot.generation,
  ...hot.recovery,
  ...extra,
  'State tax 812 kWh x $0.00030 $0.24',
  ...notices,
]

export const bills = {
  noSolar: plain('TOUD-4-9PM'),
  care: plain('TOUD-4-9PM-CARE', ['CARE discount -$74.10']),
  nem1: [...nemBase, ...nemTracked, ...notices],
  nem2: [
    ...nemBase,
    'Nonbypassable charges (NBCs)',
    charge('CTC, NDC, PPPC', 286, 0.0209),
    fire(286),
    ...nemTracked,
    ...notices,
  ],
  solarBilling: [
    ...account,
    'Amount due $153.07 Solar Billing Plan (SBP) month 6',
    'Total electricity you used this month in kWh 812',
    'Total electricity you exported this month in kWh 442',
    ...details('TOU-D-4-9PM', july),
    ...base,
    ...hot.delivery,
    fire(812),
    ...hot.generation,
    'Solar billing plan - Costs and credits for your renewable exports',
    charge('Energy export credit - Delivery', 442, -0.03156),
    charge('Energy export credit - Generation', 442, -0.03572),
    charge('Energy export bonus credit', 442, -0.016),
    ...hot.recovery,
    ...notices,
  ],
  community: [
    ...account,
    'Summary of your billing detail TOUD-4-9PM (SCE)',
    'Amount due $298.10',
    'Total electricity you used this month in kWh 812',
    ...details('TOUD-4-9PM (SCE)', july),
    ...base,
    ...hot.delivery,
    'CCA cost responsibility surcharge',
    charge('PCIA', 812, -0.00932),
    charge('CCA wildfire fund charge', 812, 0.00595),
    ...hot.recovery,
    'SUPPLY/GENERATION SAMPLE COMMUNITY POWER supplies your electricity',
    ...details('TD49', july),
    'Generation Charges',
    'Sample - On-Peak - Summer 222 kWh @ $0.18000 $39.96',
    'Sample - Mid-Peak - Summer $9.90',
    'Sample - Off-Peak - Summer 500 kWh @ 0.07000 $35.00',
    ...notices,
  ],
  tiered: [
    ...account,
    'Amount due $204.40',
    'Total electricity you used this month in kWh 600',
    ...details('D', july),
    ...base,
    'Delivery charges - Cost to deliver your electricity Energy-Summer',
    charge('Tier 1 (within baseline)', 400, 0.2),
    charge('Tier 2 (above baseline)', 200, 0.291),
    'Generation charges - Cost to generate your electricity SCE Energy-Summer',
    charge('Tier 1 (within baseline)', 400, 0.102),
    charge('Tier 2 (above baseline)', 200, 0.102),
    ...notices,
  ],
  otherUtility: [
    'San Diego Gas & Electric',
    'Electric service',
    'Service address: 1 Test Way, San Diego, CA 92101',
    'Billing period: 10/01/26 to 10/31/26',
    'Total usage: 402 kWh',
    'Total due: $188.10',
  ],
  lease: [
    'Apartment lease agreement between the landlord and the tenant for twelve months.',
    'Rent is payable on the first day of each month.',
  ],
}
bills.settlement = bills.nem2.map((line) =>
  line === 'Amount due $41.20'
    ? 'Amount due $883.20 Balance forward $12.50 Annual settlement amount $842.00'
    : line,
)

/** The text of a bill as the PDF reader returns it. */
export const textOf = (name) => bills[name].join(' ')
