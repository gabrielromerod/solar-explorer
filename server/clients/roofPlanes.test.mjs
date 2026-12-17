import assert from 'node:assert/strict'
import test from 'node:test'
import { roofPlanes } from '../../shared/contracts/production.ts'
import { planning } from '../../shared/rates/assumptions.ts'
import { readRoof } from './GoogleClient.ts'
import { planesOf, roofModel } from './roofPlanes.ts'

// A roof 20 meters wide. Its south side is below the ridge, at y = 0.
const latitude = 33.55
const longitude = -117.21
const at = (x, y) => ({
  latitude: latitude + y / 111320,
  longitude: longitude + x / (111320 * Math.cos((latitude * Math.PI) / 180)),
})
const box = (x1, y1, x2, y2) =>
  [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
    [x1, y1],
  ].map(([x, y]) => at(x, y))
const spot = (x, y, segmentIndex) => ({ center: at(x, y), segmentIndex })
const south = { pitchDegrees: 22, azimuthDegrees: 178, center: at(0, -3) }
const north = { pitchDegrees: 21, azimuthDegrees: 358, center: at(0, 3) }
const west = { pitchDegrees: 18, azimuthDegrees: 268, center: at(-12, 0) }
const model = roofModel.parse({
  roofSegmentStats: [north, south, west],
  solarPanels: [
    spot(-4, -3, 1),
    spot(0, -3, 1),
    spot(4, -3, 1),
    spot(-12, 0, 2),
    spot(0, 3, 0),
    spot(4, 3, 0),
  ],
})
const shares = (planes) =>
  planes.map(({ direction, share }) => [direction, Number(share.toFixed(3))])

test('Installed panels use the sides of the roof they are on', () => {
  const onSouth = { outline: box(-6, -5, 6, -1), squareMeters: 30 }
  assert.deepEqual(planesOf(model, [onSouth]), [
    { tilt: 22, direction: 178, share: 1 },
  ])
  // Two areas count by their size, even on the side with less sun.
  const onNorth = { outline: box(-2, 1, 6, 5), squareMeters: 10 }
  const both = planesOf(model, [onSouth, onNorth])
  assert.deepEqual(shares(both), [
    [178, 0.75],
    [358, 0.25],
  ])
  assert.ok(roofPlanes.safeParse(both).success)
})

test('An area across the ridge is divided between its sides', () => {
  const across = { outline: box(-6, -5, 6, 5), squareMeters: 50 }
  // Three modeled spots are on the south side and two on the north side.
  assert.deepEqual(shares(planesOf(model, [across])), [
    [178, 0.6],
    [358, 0.4],
  ])
})

test('An area without modeled spots uses the closest side', () => {
  const alone = { outline: box(-14, 4, -12, 6), squareMeters: 4 }
  assert.deepEqual(shares(planesOf(model, [alone])), [[268, 1]])
  const unplaced = { ...model, solarPanels: [] }
  assert.deepEqual(shares(planesOf(unplaced, [alone])), [[268, 1]])
})

test('A home without panels uses the best spots Google found', () => {
  // The best ones come first, and only a usual system's worth count.
  const many = {
    ...model,
    solarPanels: [
      ...Array(12).fill(spot(0, -3, 1)),
      ...Array(8).fill(spot(-12, 0, 2)),
      ...Array(80).fill(spot(0, 3, 0)),
    ],
  }
  assert.equal(planning.usualPanels, 15)
  assert.deepEqual(shares(planesOf(many, [])), [
    [178, 0.8],
    [268, 0.2],
  ])
})

test('A flat roof and odd angles stay valid', () => {
  // Google leaves out zeros, so a flat side can arrive without angles.
  const flat = roofModel.parse({
    roofSegmentStats: [{ center: at(0, 0) }],
    solarPanels: [{ center: at(0, 0) }],
  })
  assert.deepEqual(planesOf(flat, []), [{ tilt: 0, direction: 0, share: 1 }])
  for (const azimuthDegrees of [360, -90, 719.5]) {
    const odd = { ...south, azimuthDegrees }
    const planes = planesOf(
      { roofSegmentStats: [odd], solarPanels: [spot(0, 0, 0)] },
      [],
    )
    assert.ok(roofPlanes.safeParse(planes).success, String(azimuthDegrees))
  }
})

test('Only the largest sides count, and no model means no answer', () => {
  const sides = [40, 30, 15, 10, 5].flatMap((count, side) =>
    Array(count).fill(spot(side, 0, side)),
  )
  const roofSegmentStats = sides.map((_, i) => ({
    ...south,
    azimuthDegrees: i * 10,
  }))
  const area = { outline: box(-1, -1, 9, 1), squareMeters: 50 }
  const planes = planesOf({ roofSegmentStats, solarPanels: sides }, [area])
  assert.equal(planes.length, 4)
  assert.ok(roofPlanes.safeParse(planes).success)
  assert.equal(planesOf(roofModel.parse({}), []), undefined)
  assert.equal(planesOf(roofModel.parse({}), [area]), undefined)
})

test('A roof check reports the shape, except for another building', () => {
  const answer = (detectionStatus) => ({
    boundingBox: { sw: at(-15, -6), ne: at(15, 6) },
    solarPotential: {
      maxArrayPanelsCount: 6,
      roofSegmentStats: [north, south, west],
      solarPanels: model.solarPanels,
    },
    detectedArrays: { detectionStatus },
  })
  for (const [status, expected] of [
    ['DETECTION_STATUS_NO_ARRAYS_DETECTED', 'none-found'],
    // The shape is known even when nobody looked for panels.
    ['DETECTION_STATUS_DATA_UNAVAILABLE', 'no-coverage'],
  ]) {
    const roof = readRoof(answer(status), at(0, 0))
    assert.equal(roof.status, expected)
    assert.equal(roof.planes[0].direction, 178)
  }
  assert.deepEqual(
    readRoof(answer('DETECTION_STATUS_NO_ARRAYS_DETECTED'), at(90, 0)),
    { status: 'wrong-building' },
  )
})
