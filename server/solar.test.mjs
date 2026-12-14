import test from 'node:test'
import assert from 'node:assert/strict'
import { pvMapper, roofMapper, suggestionMapper } from './solar.ts'
import {
  solarRequest,
  countResponse,
  roofRequest,
  suggestRequest,
} from '../shared/contracts/solar.ts'
test('PVWatts maps one year without provider details', () => {
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
  const data = {
    errors: [],
    inputs: { api_key: 'example' },
    outputs: { ac_annual: 78, ac_monthly: months },
  }
  assert.deepEqual(pvMapper.parse(data), {
    annualProduction: 78,
    monthlyProduction: months,
  })
  for (const invalid of [
    undefined,
    { ac_monthly: months },
    { ...data.outputs, ac_monthly: months.slice(1) },
    { ...data.outputs, ac_annual: -1 },
    { ...data.outputs, ac_monthly: months.map((n) => -n) },
  ]) {
    assert.equal(
      pvMapper.safeParse({ ...data, outputs: invalid }).success,
      false,
    )
  }
  assert.equal(
    pvMapper.safeParse({ ...data, errors: ['failure'] }).success,
    false,
  )
})
test('Only numeric, bounded settings with a ZIP are accepted', () => {
  const valid = { zip: '02108', capacity: 5, tilt: 20, azimuth: 180 }
  assert.ok(solarRequest.safeParse(valid).success)
  for (const invalid of [
    { zip: 'zip' },
    { capacity: 0 },
    { capacity: '5' },
    { tilt: 91 },
    { azimuth: 360 },
    { api_key: 'example' },
  ])
    assert.equal(
      solarRequest.safeParse({ ...valid, ...invalid }).success,
      false,
    )
})
test('One Census match supplies the ZIP and removes provider metadata', () => {
  const input = {
    coordinates: { x: -77, y: 38 },
    matchedAddress: 'Example St, Washington DC, 20500',
    addressComponents: { zip: '20500' },
    tigerLine: { id: 1 },
  }
  assert.deepEqual(roofMapper.parse(input), {
    center: { latitude: 38, longitude: -77 },
    address: input.matchedAddress,
    zip: '20500',
  })
  for (const changes of [
    { coordinates: { x: 181, y: 38 } },
    { matchedAddress: '' },
    { addressComponents: { zip: 'invalid' } },
    { coordinates: null },
  ]) {
    assert.equal(roofMapper.safeParse({ ...input, ...changes }).success, false)
  }
})
test('Address lookup requires a street and ZIP while suggestions accept partial input', () => {
  assert.equal(suggestRequest.safeParse({ query: '123 M' }).success, true)
  assert.equal(suggestRequest.safeParse({ query: '123' }).success, false)
  for (const address of [
    '90210',
    '123 Main St, Albany NY',
    'New York, NY 10001',
  ])
    assert.equal(roofRequest.safeParse({ address }).success, false)
  assert.equal(
    roofRequest.safeParse({ address: '123 Main St, Albany, NY 12207-1234' })
      .success,
    true,
  )
})
test('Suggest returns unique complete addresses and discards collections and provider keys', () => {
  const home = {
    text: '123 Main St, Albany, NY, 12207, USA',
    magicKey: 'opaque',
    isCollection: false,
  }
  assert.deepEqual(
    suggestionMapper.parse({
      suggestions: [
        home,
        home,
        { ...home, text: '12207' },
        {
          ...home,
          text: '10 Other Ave, Albany, NY, 12207, USA',
          isCollection: true,
        },
      ],
    }),
    { addresses: ['123 Main St, Albany, NY 12207'] },
  )
  assert.equal(suggestionMapper.safeParse({ error: true }).success, false)
})
test('Panel estimates distinguish an unclear roof from zero visible panels', () => {
  for (const panels of [null, 0, 12])
    assert.ok(countResponse.safeParse({ panels }).success)
  for (const panels of [-1, 0.3, '10'])
    assert.equal(countResponse.safeParse({ panels }).success, false)
})
