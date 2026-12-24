import assert from 'node:assert/strict'
import test from 'node:test'
import { sceBounds } from '../shared/contracts/home.ts'
import areas from './serviceArea.json' with { type: 'json' }
import { inSceArea } from './serviceArea.ts'

const at = (latitude, longitude) => inSceArea({ latitude, longitude })

test('Cities that SCE serves are inside its area', () => {
  for (const [city, ...point] of [
    ['Murrieta', 33.56, -117.21],
    ['Long Beach', 33.77, -118.19],
    ['Irvine', 33.68, -117.82],
    ['Santa Barbara', 34.42, -119.7],
    ['Visalia', 36.33, -119.29],
    ['Palm Springs', 33.83, -116.54],
    ['Corona', 33.87, -117.57],
  ])
    assert.equal(at(...point), true, city)
})

test('Cities with another utility are outside it', () => {
  for (const [city, ...point] of [
    ['Los Angeles', 34.054, -118.2426],
    ['San Diego', 32.72, -117.16],
    // These run their own utility inside SCE's outline.
    ['Riverside', 33.98, -117.375],
    ['Anaheim', 33.835, -117.91],
    ['Pasadena', 34.148, -118.144],
    ['Banning', 33.926, -116.876],
  ])
    assert.equal(at(...point), false, city)
})

test('Suggestions look in the rectangle around every outline', () => {
  const points = areas.sce.flatMap(([outline]) => outline)
  const [longitudes, latitudes] = [0, 1].map((i) => points.map((p) => p[i]))
  assert.deepEqual(sceBounds, {
    west: Math.min(...longitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    north: Math.max(...latitudes),
  })
})
