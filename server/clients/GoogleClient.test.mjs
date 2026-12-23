import assert from 'node:assert/strict'
import test from 'node:test'
import { GoogleClient, pause, readRoof } from './GoogleClient.ts'

// A square 10 meters wide in Murrieta, with a hole 2 meters wide.
const latitude = 33.55
const longitude = -117.21
const north = (meters) => latitude + meters / 111320
const east = (meters) =>
  longitude + meters / (111320 * Math.cos((latitude * Math.PI) / 180))
const square = (from, to) =>
  [
    [from, from],
    [to, from],
    [to, to],
    [from, to],
    [from, from],
  ].map(([x, y]) => [east(x), north(y)])
const center = { latitude: north(5), longitude: east(5) }
const boundingBox = {
  sw: { latitude: north(-5), longitude: east(-5) },
  ne: { latitude: north(15), longitude: east(15) },
}
const provider = {
  boundingBox,
  solarPotential: { maxArrayPanelsCount: 26 },
  detectedArrays: {
    detectionStatus: 'DETECTION_STATUS_ARRAYS_DETECTED',
    latestCaptureDate: { year: 2025, month: 3, day: 2 },
    arrays: [
      {
        polygonGeojson: {
          type: 'Polygon',
          coordinates: [square(0, 10), square(4, 6)],
        },
      },
    ],
  },
}
const place = {
  placeId: 'place-1',
  location: center,
  granularity: 'ROOFTOP',
  formattedAddress: '24601 Test Ave, Murrieta, CA 92562, USA',
  postalAddress: { regionCode: 'US', administrativeArea: 'CA' },
}

function clientFor(t, ...responses) {
  const reserved = []
  const waits = []
  const { mock } = t.mock.method(globalThis, 'fetch', async () =>
    responses.length > 1 ? responses.shift() : responses[0].clone(),
  )
  const client = new GoogleClient({
    key: 'mock-key',
    reserve: async (service) => void reserved.push(service),
    sleep: async (milliseconds) => void waits.push(milliseconds),
    random: () => 0,
  })
  return { client, mock, reserved, waits }
}

test('Found panels become an area and an estimated count', () => {
  const roof = readRoof(provider, center)
  assert.equal(roof.status, 'found')
  assert.ok(Math.abs(roof.squareMeters - 96) < 0.1)
  assert.equal(roof.estimatedCount, 49)
  assert.equal(roof.roofCapacity, 26)
  assert.equal(roof.capturedOn, '2025-03-02')
  assert.equal(roof.areas[0].length, 2)
})

test('A roof without panels, another building and no imagery stay apart', () => {
  const status = (detectionStatus, point = center) =>
    readRoof({ boundingBox, detectedArrays: { detectionStatus } }, point).status
  assert.equal(status('DETECTION_STATUS_NO_ARRAYS_DETECTED'), 'none-found')
  assert.equal(status('DETECTION_STATUS_DATA_UNAVAILABLE'), 'no-coverage')
  assert.equal(readRoof({ boundingBox }, center).status, 'no-coverage')
  assert.equal(
    status('DETECTION_STATUS_NO_ARRAYS_DETECTED', {
      latitude,
      longitude: east(40),
    }),
    'wrong-building',
  )
  // Panels that were announced but not sent are an error, not a zero.
  assert.throws(() =>
    readRoof(
      {
        boundingBox,
        detectedArrays: { ...provider.detectedArrays, arrays: [] },
      },
      center,
    ),
  )
})

test('An address gives one California building', async (t) => {
  const { client, mock, reserved } = clientFor(
    t,
    Response.json({ results: [place] }),
  )
  assert.deepEqual(await client.locate('24601 Test Ave/2, Murrieta'), {
    address: '24601 Test Ave, Murrieta, CA 92562',
    placeId: 'place-1',
    center,
  })
  const [url, options] = mock.calls[0].arguments
  assert.equal(
    url.pathname,
    '/v4/geocode/address/24601%20Test%20Ave%2F2%2C%20Murrieta',
  )
  assert.doesNotMatch(url.href, /mock-key/)
  assert.equal(options.headers['X-Goog-Api-Key'], 'mock-key')
  assert.deepEqual(reserved, ['address'])
})

test('A street, another state or no result asks to check the address', async (t) => {
  for (const results of [
    [{ ...place, granularity: 'GEOMETRIC_CENTER', postalAddress: undefined }],
    [
      {
        ...place,
        postalAddress: { regionCode: 'US', administrativeArea: 'NV' },
      },
    ],
    [],
  ]) {
    const { client, mock } = clientFor(t, Response.json({ results }))
    await assert.rejects(client.locate('1 Test Way'), { code: 'not_found' })
    mock.restore()
  }
})

test('A less exact match needs the same number and city', async (t) => {
  const near = {
    ...place,
    granularity: 'RANGE_INTERPOLATED',
    types: ['street_address'],
    postalAddress: { ...place.postalAddress, locality: 'Murrieta' },
  }
  const find = async (result, address) => {
    const { client, mock } = clientFor(t, Response.json({ results: [result] }))
    try {
      return await client.locate(address)
    } catch (error) {
      return error.code
    } finally {
      mock.restore()
    }
  }
  const asked = '24601 Test Avenue, Murrieta, CA 92562'
  assert.equal((await find(near, asked)).placeId, 'place-1')
  const middle = {
    ...near,
    granularity: 'GEOMETRIC_CENTER',
    types: ['premise'],
  }
  assert.equal((await find(middle, asked)).placeId, 'place-1')
  for (const [result, address] of [
    [near, '24603 Test Avenue, Murrieta, CA'],
    [near, '24601 Test Avenue, Temecula, CA'],
    [near, 'Test Avenue, Murrieta, CA'],
    [{ ...near, types: ['route'] }, asked],
    [{ ...near, postalAddress: place.postalAddress }, asked],
  ])
    assert.equal(await find(result, address), 'not_found', address)
})

test('A busy answer is tried again, and every try is counted', async (t) => {
  const busy = new Response('', { status: 429 })
  const { client, reserved, mock } = clientFor(
    t,
    busy,
    busy,
    Response.json(provider),
  )
  assert.equal((await client.findPanels(center)).estimatedCount, 49)
  assert.equal(reserved.length, 3)
  mock.restore()
  const { client: blocked, reserved: tries, waits } = clientFor(t, busy)
  await assert.rejects(blocked.findPanels(center), {
    code: 'service_unavailable',
  })
  assert.equal(tries.length, 4, 'the first try and three more')
  assert.deepEqual(waits, [500, 1000, 2000])
})

test('Waits double, with a little chance, and follow Retry-After', async (t) => {
  assert.equal(
    pause(0, () => 0),
    500,
  )
  assert.equal(
    pause(2, () => 0),
    2000,
  )
  assert.equal(
    pause(1, () => 0.999),
    1200,
  )
  const told = new Response('', {
    status: 429,
    headers: { 'retry-after': '3' },
  })
  const { client, waits, reserved } = clientFor(
    t,
    told,
    Response.json(provider),
  )
  await client.findPanels(center)
  assert.deepEqual(waits, [3000])
  assert.equal(reserved.length, 2)
})

test('No imagery is an answer, and provider errors stay on the server', async (t) => {
  const { client, mock } = clientFor(t, new Response('', { status: 404 }))
  assert.deepEqual(await client.findPanels(center), { status: 'no-coverage' })
  mock.restore()
  const { client: refused } = clientFor(
    t,
    Response.json({ error: 'mock-key is blocked' }, { status: 403 }),
  )
  await assert.rejects(refused.findPanels(center), (error) => {
    assert.equal(error.code, 'service_unavailable')
    assert.doesNotMatch(error.message, /403|key/)
    assert.match(error.cause.message, /403/)
    return true
  })
})

test('A malformed mapped address is a provider failure', async (t) => {
  const { client } = clientFor(
    t,
    Response.json({ results: [{ ...place, placeId: '' }] }),
  )
  await assert.rejects(client.locate(place.formattedAddress), {
    code: 'service_unavailable',
  })
})
