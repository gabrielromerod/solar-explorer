import assert from 'node:assert/strict'
import test from 'node:test'
import { priceAt, priceNow } from './priceNow.ts'

test('Prices follow the season, the day and the hour in California', () => {
  for (const [time, price] of [
    ['2026-12-16T15:59:00-08:00', 0.334],
    ['2026-12-16T16:00:00-08:00', 0.519],
    ['2026-12-16T21:00:00-08:00', 0.376],
    ['2026-12-19T17:00:00-08:00', 0.519],
    ['2026-07-15T17:00:00-07:00', 0.604],
    ['2026-07-18T17:00:00-07:00', 0.461],
    ['2026-07-15T10:00:00-07:00', 0.344],
    ['2026-09-30T20:59:00-07:00', 0.604],
    ['2026-10-01T17:00:00-07:00', 0.519],
  ])
    assert.equal(priceAt(new Date(time)), price, time)
})

test('The next price comes with the hour it starts', () => {
  const now = (time) => priceNow(new Date(time))
  assert.deepEqual(now('2026-12-16T14:30:00-08:00'), {
    price: 0.334,
    next: 0.519,
    from: 16,
  })
  assert.deepEqual(now('2026-12-16T23:30:00-08:00'), {
    price: 0.376,
    next: 0.334,
    from: 8,
  })
  assert.deepEqual(now('2026-07-15T22:00:00-07:00'), {
    price: 0.344,
    next: 0.604,
    from: 16,
  })
})
