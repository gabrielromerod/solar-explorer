import assert from 'node:assert/strict'
import test from 'node:test'
import { solarRequest } from './solar.ts'

test('PVWatts accepts a roof location or a ZIP code and rejects bad coordinates', () => {
  const inputs = { capacity: 4, zip: '20500', tilt: 20, azimuth: 127 }
  const accepts = (position) =>
    solarRequest.safeParse({ ...inputs, position }).success
  assert.equal(solarRequest.safeParse(inputs).success, true)
  assert.equal(accepts({ latitude: 38.9, longitude: -77 }), true)
  assert.equal(accepts({ latitude: 91, longitude: 0 }), false)
})
