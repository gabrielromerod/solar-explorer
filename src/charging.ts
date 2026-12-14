import type { ChargingPlan } from '../shared/contracts/profile.ts'
import cars from './us-evs.json' with { type: 'json' }

export const makes = [...new Set(cars.map((car) => car.make))].sort((a, b) =>
  a.localeCompare(b),
)
export function vehicles(make: string, model?: string, year?: number) {
  return cars.filter(
    (car) =>
      car.make === make &&
      (!model || car.model === model) &&
      (!year || car.years.includes(year)),
  )
}

export const levels: {
  name: ChargingPlan['level']
  description: string
  kw: number
}[] = [
  { name: 'Level 1', description: 'Regular outlet · 120 V', kw: 1.44 },
  { name: 'Level 2', description: 'Home charger · 240 V', kw: 7.2 },
]
export const sampleRates = { peak: 48, regular: 24 }
export const defaults: Omit<ChargingPlan, 'level'> & {
  level: (typeof levels)[number]
} = {
  make: 'Ford',
  model: 'Mustang Mach-E',
  year: 2024,
  version: 'Standard',
  batteryOverride: null,
  from: 20,
  to: 80,
  weekly: 2,
  level: levels[1]!,
  start: 18,
  efficiency: 90,
}

export function vehicleDetails(plan: typeof defaults) {
  const car = vehicles(plan.make, plan.model, plan.year).find(
    (c) => c.version === plan.version,
  )
  return {
    battery: plan.batteryOverride ?? String(car?.usableKwh ?? 75),
    estimated:
      plan.batteryOverride === null && !car?.verifiedYears.includes(plan.year),
  }
}

export function estimateCharging(
  plan: typeof defaults,
  rates = plan.rates ?? sampleRates,
) {
  const { from, to, weekly, start, efficiency } = plan
  const capacity = Number(vehicleDetails(plan).battery)
  const power = plan.level.kw
  if (!Number.isFinite(capacity) || capacity <= 0 || capacity > 300)
    return 'In Advanced settings, enter a battery size above 0 and up to 300 kWh.'
  if (to <= from) return 'Set the target above the starting charge.'
  const stored = (capacity * (to - from)) / 100
  const grid = (stored * 100) / efficiency
  const duration = grid / power
  if (Math.ceil(duration / 24) * weekly > 7)
    return `Each charge takes about ${duration.toFixed(1)} hours. At the same start time, these sessions won’t fit in a week. Try fewer sessions or a smaller charge range.`
  const sessions = (weekly * 52) / 12
  function cost(hour: number) {
    let peakHours = 0
    for (let begin = 16; begin < hour + duration; begin += 24) {
      peakHours += Math.max(
        0,
        Math.min(hour + duration, begin + 5) - Math.max(hour, begin),
      )
    }
    const peakEnergy = power * peakHours
    return {
      peakEnergy,
      monthly:
        (peakEnergy * rates.peak + (grid - peakEnergy) * rates.regular) *
        sessions,
    }
  }
  return {
    stored,
    grid,
    duration,
    monthlyGrid: grid * sessions,
    selected: cost(start),
    night: cost(21),
  }
}
