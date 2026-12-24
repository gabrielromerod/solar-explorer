import assert from 'node:assert/strict'
import test from 'node:test'
import { openDatabase } from '../database.ts'
import { isolateMongo } from '../testDatabase.mjs'
import { PvwattsClient, readProduction, roundRequest } from './PvwattsClient.ts'

const monthly = Array.from({ length: 12 }, (_, i) => 600 + i)
// Every day makes 2,000 W at noon, and 4,000 W at noon in February.
const ac = Array.from({ length: 8760 }, (_, hour) => {
  const day = Math.floor(hour / 24)
  return hour % 24 !== 12 ? 0 : day >= 31 && day < 59 ? 4000 : 2000
})
const answer = {
  errors: [],
  outputs: { ac_monthly: monthly, ac },
  station_info: { tz: -8 },
}
const request = {
  center: { latitude: 33.5539, longitude: -117.2139 },
  kilowatts: 7.2,
  planes: [{ tilt: 20, direction: 180, share: 1 }],
}

test('A year of hours becomes a typical day for each month', () => {
  const result = readProduction(answer)
  assert.deepEqual(result.monthly, monthly)
  assert.equal(result.typicalDays[0][12], 2)
  assert.equal(result.typicalDays[1][12], 4)
  assert.equal(result.typicalDays[2][12], 2)
  assert.equal(result.typicalDays[11][11], 0)
  for (const broken of [
    { ...answer, errors: ['bad location'] },
    { ...answer, station_info: { tz: -5 } },
    { ...answer, outputs: { ac_monthly: monthly, ac: ac.slice(1) } },
  ])
    assert.throws(() => readProduction(broken))
})

test('Close requests share an answer, which survives a restart', async (t) => {
  t.after(isolateMongo(false))
  const { mock } = t.mock.method(globalThis, 'fetch', async () =>
    Response.json(answer),
  )
  let reserved = 0
  const options = {
    key: 'mock-key',
    production: true,
    reserve: async () => void reserved++,
  }
  let store = await openDatabase(false)
  try {
    const client = new PvwattsClient({ ...options, db: store.db })
    await client.prepare()
    await client.estimate(request)
  } finally {
    await store.close()
  }
  store = await openDatabase(false)
  try {
    const client = new PvwattsClient({ ...options, db: store.db })
    const nearby = { latitude: 33.5541, longitude: -117.2141 }
    const again = await client.estimate({ ...request, center: nearby })
    assert.deepEqual(again, readProduction(answer))
    assert.equal(mock.callCount(), 1)
    assert.equal(reserved, 1)
    await client.estimate({ ...request, kilowatts: 8 })
    assert.equal(mock.callCount(), 2)
    const [url, { headers }] = mock.calls[0].arguments
    assert.doesNotMatch(url, /mock-key|33\.5539/)
    assert.equal(headers['X-Api-Key'], 'mock-key')
    // Expiration applies even before MongoDB runs its cleanup task.
    await store.db.collection('production_estimates').updateMany(
      {},
      {
        $set: { expiresAt: new Date(0) },
      },
    )
    await client.estimate(request)
    assert.equal(mock.callCount(), 3)
    // A failure isn't remembered.
    mock.mockImplementation(async () => new Response('', { status: 500 }))
    const other = {
      ...request,
      planes: [{ tilt: 5, direction: 180, share: 1 }],
    }
    await assert.rejects(client.estimate(other), {
      code: 'service_unavailable',
    })
    mock.mockImplementation(async () => Response.json(answer))
    await client.estimate(other)
  } finally {
    await store.close()
  }
})

test('Each side of a roof counts for its share of the panels', async (t) => {
  t.after(isolateMongo(false))
  // West makes half of what south makes.
  const { mock } = t.mock.method(globalThis, 'fetch', async (url) => {
    const factor = new URL(url).searchParams.get('azimuth') === '270' ? 0.5 : 1
    return Response.json({
      ...answer,
      outputs: {
        ac_monthly: monthly.map((kwh) => kwh * factor),
        ac: ac.map((watts) => watts * factor),
      },
    })
  })
  const store = await openDatabase(false)
  try {
    let reserved = 0
    const client = new PvwattsClient({
      key: 'mock-key',
      production: true,
      db: store.db,
      reserve: async () => void reserved++,
    })
    await client.prepare()
    const { monthly: made, typicalDays } = await client.estimate({
      ...request,
      planes: [
        { tilt: 22, direction: 180, share: 0.75 },
        { tilt: 18, direction: 270, share: 0.25 },
      ],
    })
    // 75% at full output and 25% at half of it.
    assert.ok(Math.abs(made[0] - 600 * 0.875) < 1e-9)
    assert.equal(typicalDays[0][12], 2 * 0.875)
    assert.equal(reserved, 2)
    const asked = mock.calls
      .map(({ arguments: [url] }) => new URL(url).searchParams)
      .map((query) => [query.get('tilt'), query.get('azimuth')].join('/'))
    assert.deepEqual(asked.sort(), ['18/270', '22/180'])
  } finally {
    await store.close()
  }
})

test('Rounding keeps a valid direction, and production needs a key', () => {
  assert.equal(
    roundRequest({ ...request, tilt: 20, direction: 359.8 }).direction,
    '0',
  )
  assert.throws(
    () => new PvwattsClient({ production: true }),
    /PVWATTS_API_KEY/,
  )
})
