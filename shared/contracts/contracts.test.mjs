import assert from 'node:assert/strict'
import test from 'node:test'
import { analysisRequest, insight } from './analysis.ts'
import { addressRequest, homeUpdate, savedHome } from './home.ts'
import { production, productionRequest } from './production.ts'
import { billMonth, billReading, photoReadRequest } from './bill.ts'
import { roofResult } from './roof.ts'

const bill = {
  issuer: 'SCE',
  startsOn: '2026-07-01',
  endsOn: '2026-07-31',
  discounted: false,
  periods: [],
  otherAmounts: [],
  solar: false,
  history: [],
}
const center = { latitude: 33.55, longitude: -117.21 }
const answers = {
  hasPanels: null,
  panelEstimate: null,
  approval: {
    approved: null,
    appliedInTime: null,
    movedInFirst: null,
    livedHereSince: null,
  },
  habits: {
    airConditioning: false,
    dryerLoads: 0,
    dishwasherRuns: 0,
    ev: null,
    weeklyMiles: null,
    charging: null,
    battery: null,
  },
}
const update = { revision: 0, address: '1 Test Way, Corona', answers }
const home = { ...update, id: crypto.randomUUID(), revision: 1, bills: [bill] }
const ring = [center, center, center, center]
const found = {
  status: 'found',
  areas: [[ring]],
  squareMeters: 35,
  estimatedCount: 18,
}
const day = Array(24).fill(0)
const rule = {
  id: 'W2',
  values: { share: 0.38 },
  estimated: false,
  sources: [],
}

/** Checks one valid value, then that each change to it is refused. */
function refuses(schema, valid, changes) {
  assert.deepEqual(schema.parse(valid), valid)
  for (const change of changes)
    assert.equal(
      schema.safeParse({ ...valid, ...change }).success,
      false,
      JSON.stringify(change),
    )
}

test('A bill needs an issuer and sensible dates, and nothing else', () => {
  refuses(billReading, bill, [
    { issuer: 'SDG&E' },
    { startsOn: undefined },
    { endsOn: '2026-06-01' },
    { endsOn: '2027-07-31' },
    { endsOn: '2026-02-30' },
    { imports: -1 },
    { amountDue: '120' },
    { plan: 'TOUD-4-9PM' },
    { accountNumber: '700' },
    { periods: [{ season: 'fall', period: 'on-peak' }] },
  ])
  assert.equal(billMonth(bill), '2026-07')
})

test('Photos must be JPEG, and one bill has at most ten', () => {
  refuses(photoReadRequest, { images: ['/9j/AA=='] }, [
    { images: [] },
    { images: ['iVBORw=='] },
    { images: ['bad!'] },
    { images: Array(11).fill('/9j/AA==') },
  ])
})

test('Homes keep one bill for each month, oldest first', () => {
  refuses(addressRequest, { address: '1 Test Way' }, [{ address: ' 1 ' }])
  refuses(homeUpdate, update, [
    { revision: -1 },
    { owner: 'someone' },
    {
      answers: {
        ...answers,
        panelEstimate: { count: 201, status: 'confirmed', source: 'user' },
      },
    },
    { center: { latitude: 91, longitude: 0 } },
  ])
  const later = { ...bill, startsOn: '2026-08-01', endsOn: '2026-08-31' }
  refuses(savedHome, { ...home, bills: [bill, later] }, [
    { id: 'home' },
    { revision: 0 },
    { bills: [later, bill] },
    { bills: [bill, bill] },
    { bills: [{ ...bill, endsOn: '2026-07-14' }, bill] },
  ])
})

test('A roof check has four outcomes, and only one carries a count', () => {
  refuses(roofResult, found, [
    { status: 'maybe' },
    { estimatedCount: 0 },
    { areas: [] },
    { areas: [[ring.slice(1)]] },
  ])
  for (const status of ['none-found', 'wrong-building', 'no-coverage']) {
    assert.ok(roofResult.safeParse({ status }).success)
    assert.equal(
      roofResult.safeParse({ status, estimatedCount: 4 }).success,
      false,
    )
  }
})

const plane = { tilt: 20, direction: 180, share: 1 }
test('Production covers twelve months and a full day of each', () => {
  refuses(productionRequest, { center, kilowatts: 7.2, planes: [plane] }, [
    { kilowatts: 0 },
    { zip: '92562' },
    { planes: [] },
    { planes: [{ ...plane, tilt: 91 }] },
    { planes: [{ ...plane, direction: 360 }] },
    // The shares have to add up, and five sides are too many.
    { planes: [{ ...plane, share: 0.5 }] },
    { planes: Array(5).fill({ ...plane, share: 0.2 }) },
  ])
  refuses(
    production,
    { monthly: Array(12).fill(9), typicalDays: Array(12).fill(day) },
    [
      { monthly: Array(11).fill(9) },
      { typicalDays: Array(12).fill(day.slice(1)) },
      { monthly: Array(12).fill(-1) },
    ],
  )
})

test('An analysis works with only a bill, and insights show their sources', () => {
  refuses(analysisRequest, { bill, earlierBills: [] }, [{ bill: undefined }])
  refuses(insight, rule, [
    { id: 'Z9' },
    { range: { low: 2, high: 1 } },
    {
      sources: [
        { label: 'SCE', url: 'http://sce.com', checkedDate: '2026-12-16' },
      ],
    },
    { text: 'Advice' },
  ])
})

test('Billing periods include both endpoints and last at most 100 days', () => {
  const period = { ...bill, startsOn: '2026-01-01', endsOn: '2026-04-10' }
  for (const endsOn of ['2026-01-01', '2026-01-02', '2026-04-10'])
    billReading.parse({ ...period, endsOn })
  refuses(billReading, period, [
    { endsOn: '2025-12-31' },
    { endsOn: '2026-04-11' },
  ])
})
