import type { Source } from '../contracts/analysis.ts'

const checkedDate = '2026-12-16'
const from = (label: string, url: string) =>
  ({ label, url, checkedDate }) satisfies Source

/** Electricity each appliance uses. */
export const loads = {
  dryer: {
    kwhPerLoad: 2.15,
    source: from(
      'ENERGY STAR dryers',
      'https://www.energystar.gov/products/clothes_dryers/key_product_criteria',
    ),
  },
  dishwasher: {
    kwhPerRun: 1.1,
    source: from(
      'ENERGY STAR dishwashers',
      'https://www.energystar.gov/products/dishwashers/key_product_criteria',
    ),
  },
  airConditioner: {
    kilowatts: 2.7,
    source: from(
      'U.S. Department of Energy',
      'https://www.energy.gov/cmei/femp/purchasing-energy-efficient-residential-central-air-conditioners',
    ),
  },
  car: {
    kwhPerMile: 0.3,
    /** Used only when the person doesn't know. The source wasn't rechecked. */
    milesPerYear: 10812,
    source: from(
      'Alternative Fuels Data Center',
      'https://afdc.energy.gov/fuels/electricity-benefits',
    ),
  },
} as const

/** Planning choices with no outside source. The app labels them as such. */
export const planning = {
  checkedDate,
  applianceRange: 0.15,
  shiftedCoolingHours: [1, 2],
  ownSaving: 5,
  /** The share of evening use that a small change could move. */
  shiftedShare: 0.1,
  /** A typical year by SCE price: holidays count as weekend days. */
  yearDays: { weekday: 86, weekend: 36, winter: 243 },
  /** The yearly increase used to compare leases. */
  leaseIncrease: 0.02,
  loanYears: 15,
  /** Added panels compared when the size limit doesn't apply, in kW. */
  addedKilowatts: 1,
  priceGrowthAfter2029: [0.03, 0.05],
  batteryWear: 0.02,
  panelWear: 0.0075,
  /**
   * Only for a roof Google has no model of. Degrees from flat, and clockwise
   * from north, so it faces south.
   */
  usualRoof: { tilt: 20, direction: 180 },
  /** Panels placed on Google's best spots when a home has none yet. */
  usualPanels: 15,
} as const

export const panel = {
  watts: 400,
  squareMeters: 1.96,
  source: from(
    'Google Solar API',
    'https://developers.google.com/maps/documentation/solar/building-insights',
  ),
} as const

export const solarPrice = {
  perWatt: 3.3,
  source: from(
    'Berkeley Lab, California median',
    'https://emp.lbl.gov/sites/default/files/2026-08/Distributed%20Solar%20&%20Storage-2026%20Data%20Update_FINAL.pdf',
  ),
} as const

export const battery = {
  kwh: 12.5,
  pricePerKwh: 1130,
  priceSource: from(
    'EnergySage, first half of 2026',
    'https://www.energysage.com/news/home-energy-market-h1-2026-highlights/',
  ),
  years: 15,
  efficiency: 0.85,
  lifeSource: from(
    'NREL ATB 2025',
    'https://atb.nlr.gov/electricity/2025/residential_battery_storage',
  ),
} as const

export const loan = {
  low: 0.0524,
  lowSource: from(
    'Solar.com sample loan',
    'https://www.solar.com/learn/lease-vs-buy-solar-california/',
  ),
  high: 0.119,
  highSource: from(
    'Federal Reserve G.19, August 2026',
    'https://www.federalreserve.gov/releases/g19/current/',
  ),
} as const

export const lease = {
  years: [20, 25],
  yearlyIncrease: [0.01, 0.03],
  source: from('EnergySage', 'https://www.energysage.com/solar/solar-leases/'),
} as const

/** Home solar and batteries finished after 2025 get no federal tax credit. */
export const federalTaxCredit = {
  value: 0,
  source: from(
    'IRS',
    'https://www.irs.gov/newsroom/faqs-for-modification-of-sections-25c-25d-25e-30c-30d-45l-45w-and-179d-under-public-law-119-21-139-stat-72-july-4-2025-commonly-known-as-the-one-big-beautiful-bill-obbb',
  ),
} as const
