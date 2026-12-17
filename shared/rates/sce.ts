/** Full prices in dollars per kWh: delivery, generation and per-kWh surcharges. */
export const tou49 = {
  source: 'SCE Schedule TOU-D',
  effectiveDate: '2026-10-01',
  checkedDate: '2026-12-15',
  summer: { weekdayPeak: 0.604, weekendPeak: 0.461, other: 0.344 },
  winter: { evening: 0.519, night: 0.376, day: 0.334 },
} as const

/** Electricity for one dryer load, in kWh. */
export const dryerLoad = 2.15
