import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bearing } from './roof.ts'
import { advice, pricePairs } from './insights.ts'
import { solarRequest } from '../shared/contracts/solar.ts'
test('Compare prices only within one season and label mid-peak separately', () => {
  const energyRates = [
    ['Summer', 'on peak', 0.5],
    ['Summer', 'mid peak', 0.4],
    ['Summer', 'off peak', 0.25],
    ['Winter', 'mid peak', 0.3],
  ].map(([season, period, delivery]) => ({
    season,
    period,
    delivery,
    generation: 0.1,
  }))
  assert.deepEqual(pricePairs({ energyRates }), [
    { season: 'Summer', period: 'Peak', high: 0.6, low: 0.35 },
    { season: 'Summer', period: 'Mid-peak', high: 0.5, low: 0.35 },
  ])
})
test('Use the selected appliance and avoid promising savings without prices', () => {
  const bill = { peakWindow: '4–9 pm', peak: 10 }
  const routine = { device: 'dishwasher', timing: 'Often', hours: 1 }
  assert.match(advice(bill, routine), /Add your prices/)
  assert.match(
    advice({ ...bill, peakPrice: 50, offPrice: 25 }, routine),
    /dishwasher outside/,
  )
  assert.match(advice(bill, { ...routine, timing: 'Never' }), /already avoid/)
})
test('Panel direction uses the downhill edge relative to the panel center', () => {
  const points = [
    [34, -118.001],
    [34, -117.999],
  ]
  for (const [edge, angle] of [
    [[34.001, -118], 0],
    [[34, -117.999], 90],
    [[33.999, -118], 180],
    [[34, -118.001], 270],
  ])
    assert.equal(bearing(points, edge), angle)
})
test('PVWatts accepts a roof location or ZIP fallback and rejects invalid coordinates', () => {
  const inputs = { capacity: 4, zip: '20500', tilt: 20, azimuth: 127 }
  assert.ok(solarRequest.safeParse(inputs).success)
  assert.ok(
    solarRequest.safeParse({
      ...inputs,
      position: { latitude: 38.9, longitude: -77 },
    }).success,
  )
  assert.equal(
    solarRequest.safeParse({
      ...inputs,
      position: { latitude: 91, longitude: 0 },
    }).success,
    false,
  )
})
import { addressZip, billAddress } from './address.ts'
test('Bill addresses keep an existing ZIP and can supply a missing one', () => {
  assert.equal(addressZip('12345 Test St, MA 02108-1234'), '02108')
  assert.equal(addressZip('12345 Test St'), undefined)
  assert.equal(billAddress('12 Test St', '90012'), '12 Test St 90012')
  assert.equal(billAddress('12 Test St 90012', '90012'), '12 Test St 90012')
  assert.equal(billAddress('', '90012'), '')
})

import { matchesHome } from './address.ts'
test('Reuse a roof pin only for a matching address and ZIP', () => {
  const home = { address: '100 Main St, Los Angeles CA 90012', zip: '90012' }
  assert.ok(
    matchesHome({ address: '100 MAIN ST, LOS ANGELES CA', zip: '90012' }, home),
  )
  assert.ok(
    !matchesHome({ address: '102 Main St, Los Angeles CA 90012' }, home),
  )
  assert.ok(!matchesHome({ ...home, zip: '90013' }, home))
  assert.ok(!matchesHome({ zip: '90012' }, home))
  assert.ok(!matchesHome(home))
})
