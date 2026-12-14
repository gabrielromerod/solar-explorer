import assert from 'node:assert/strict'
import test from 'node:test'
import cars from './us-evs.json' with { type: 'json' }
import {
  defaults,
  estimateCharging,
  levels,
  vehicleDetails,
} from './charging.ts'

test('Each vehicle selection resolves to a single capacity', () => {
  const seen = new Set()
  const available = new Set()
  for (const car of cars) {
    assert.ok(car.usableKwh > 0 && car.usableKwh <= 300)
    assert.ok(car.verifiedYears.every((y) => car.years.includes(y)))
    for (const year of car.years) {
      const key = JSON.stringify([car.make, car.model, year, car.version])
      assert.ok(!seen.has(key), key)
      seen.add(key)
      available.add(year)
      const plan = {
        ...defaults,
        make: car.make,
        model: car.model,
        version: car.version,
        year,
      }
      assert.equal(Number(vehicleDetails(plan).battery), car.usableKwh)
      assert.equal(typeof estimateCharging(plan), 'object')
    }
  }
  assert.deepEqual(
    [...available].sort(),
    [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
  )
})
test('Model year changes capacity while keeping the charge range', () => {
  const result = estimateCharging(defaults)
  assert.equal(result.grid, 48)
  assert.equal(result.monthlyGrid, 416)
  assert.equal(result.selected.monthly.toFixed(0), '14477')
  assert.equal(result.night.monthly.toFixed(0), '9984')
  assert.equal(estimateCharging({ ...defaults, year: 2025 }).stored, 43.8)
  assert.equal(vehicleDetails({ ...defaults, make: 'Other' }).estimated, true)
  assert.equal(
    estimateCharging({ ...defaults, batteryOverride: '60' }).stored,
    36,
  )
})
test('Level 1 includes peak hours on each day and flags overlapping sessions', () => {
  const plan = { ...defaults, level: levels[0] }
  const result = estimateCharging(plan)
  assert.equal(Math.round(result.duration * 60), 2000)
  assert.equal(result.selected.peakEnergy, 8 * 1.44)
  assert.equal(result.night.peakEnergy, 5 * 1.44)
  assert.equal(typeof estimateCharging({ ...plan, weekly: 4 }), 'string')
  assert.equal(typeof estimateCharging({ ...plan, from: 80, to: 20 }), 'string')
})

import { billSchedules, daytimeBalance } from './timeOfUse.ts'
import { preferences } from '../shared/contracts/profile.ts'
test('SCE rates follow the bill season, including a split statement', () => {
  const bill = {
    provider: 'SCE',
    rate: 'TOUD-4-9PM',
    month: '2026-10',
    periods: [{ label: 'super off peak', imports: 10, exports: 24 }],
    energyRates: [
      ['Summer', 'on peak', 0.5],
      ['Summer', 'mid peak', 0.4],
      ['Summer', 'off peak', 0.3],
      ['Winter', 'super off peak', 0.2],
      ['Winter', 'off peak', 0.25],
      ['Winter', 'mid peak', 0.45],
    ].map(([season, period, delivery]) => ({
      season,
      period,
      delivery,
      generation: 0.1,
    })),
  }
  assert.deepEqual(
    billSchedules(bill).map((s) => s.label),
    ['Winter', 'Summer weekday', 'Summer weekend'],
  )
  assert.equal(billSchedules({ ...bill, month: '2026-07' })[0].peak, 60)
  assert.equal(daytimeBalance(bill).value, 4.2)
  assert.equal(billSchedules({ ...bill, provider: 'Other' }).length, 0)
})
test('Monthly charging splits a session over 4 pm and preserves the plan', () => {
  const rates = { label: 'Winter', day: 30, peak: 60, regular: 40 }
  const plan = { ...defaults, weekly: undefined, monthly: 2, start: 14, rates }
  const result = estimateCharging(plan)
  assert.equal(result.morning.monthly, 2880)
  assert.equal(result.night.monthly, 3840)
  assert.equal(Math.round(result.selected.monthly), 4896)
  assert.equal(result.monthlyGrid, 96)
  const ev = { ...plan, level: plan.level.name }
  assert.equal(preferences.parse({ name: '', ev }).ev.monthly, 2)
  assert.equal(
    preferences.safeParse({ name: '', ev: { ...ev, weekly: 1 } }).success,
    false,
  )
})
