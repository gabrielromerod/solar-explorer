import assert from 'node:assert/strict'
import test from 'node:test'
import { priceNow, rateAt } from './prices.ts'

test('Prices follow the season, the day and the hour in California', () => {
  for (const [time, price] of [
    ['2026-12-16T15:59:00-08:00', 0.3336],
    ['2026-12-16T16:00:00-08:00', 0.5194],
    ['2026-12-16T21:00:00-08:00', 0.37614],
    ['2026-12-19T17:00:00-08:00', 0.5194],
    ['2026-07-15T17:00:00-07:00', 0.60429],
    ['2026-07-18T17:00:00-07:00', 0.46066],
    ['2026-07-15T10:00:00-07:00', 0.34375],
    ['2026-09-30T20:59:00-07:00', 0.60429],
    ['2026-10-01T17:00:00-07:00', 0.5194],
  ])
    assert.equal(rateAt(new Date(time)).price, price, time)
})

test('The next price comes with the hour it starts', () => {
  const now = (time) => priceNow(new Date(time))
  assert.deepEqual(now('2026-12-16T14:30:00-08:00'), {
    price: 0.3336,
    next: 0.5194,
    from: 16,
  })
  assert.deepEqual(now('2026-12-16T23:30:00-08:00'), {
    price: 0.37614,
    next: 0.3336,
    from: 8,
  })
  assert.deepEqual(now('2026-07-15T22:00:00-07:00'), {
    price: 0.34375,
    next: 0.60429,
    from: 16,
  })
})

test('Summer holidays cost the same as a weekend', () => {
  const period = (time) => rateAt(new Date(time + 'T17:00:00-07:00')).period
  assert.equal(period('2029-07-04'), 'mid-peak')
  // July 4, 2027 is a Sunday, so the Monday after it counts.
  assert.equal(period('2027-07-05'), 'mid-peak')
  assert.equal(period('2028-07-05'), 'on-peak')
  assert.equal(period('2026-09-07'), 'mid-peak')
  assert.equal(period('2026-09-14'), 'on-peak')
})

test('The 5–8 pm plan uses its own hours', () => {
  const rate = (time) => rateAt(new Date(time), 'TOU-D-5-8PM')
  assert.equal(rate('2026-07-15T16:30:00-07:00').period, 'off-peak')
  assert.equal(rate('2026-07-15T17:00:00-07:00').price, 0.73715)
  assert.equal(rate('2026-07-15T20:00:00-07:00').period, 'off-peak')
  assert.equal(rate('2026-12-16T16:30:00-08:00').period, 'super-off-peak')
  assert.deepEqual(
    priceNow(new Date('2026-12-16T14:30:00-08:00'), 'TOU-D-5-8PM'),
    { price: 0.33421, next: 0.57097, from: 17 },
  )
})
