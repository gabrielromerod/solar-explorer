import assert from 'node:assert/strict'
import test from 'node:test'
import { nextSolstice, priceSteps, solarHours, sunMinutes } from './day.ts'
import { californiaTime } from './prices.ts'
import { billOf } from './samples.mjs'

// Read from NOAA's table at gml.noaa.gov/grad/solcalc/table.php on December
// 16, 2026. The clock changed on March 8 and November 1.
const dates = ['03-07', '03-08', '06-21', '10-31', '11-01', '12-21']
const places = [
  [
    'Murrieta',
    { latitude: 33.5539, longitude: -117.2139 },
    '06:09 17:51 07:08 18:51 05:39 20:02 07:07 17:57 06:08 16:56 06:49 16:45',
  ],
  [
    'Santa Barbara',
    { latitude: 34.4208, longitude: -119.6982 },
    '06:20 18:00 07:18 19:01 05:47 20:14 07:18 18:06 06:19 17:05 07:01 16:53',
  ],
  [
    'Bishop',
    { latitude: 37.3635, longitude: -118.3951 },
    '06:16 17:54 07:15 18:54 05:33 20:18 07:17 17:56 06:18 16:55 07:04 16:39',
  ],
]

test('Sunrise and sunset match NOAA within two minutes', () => {
  const minutes = (clock) => clock.slice(0, 2) * 60 + Number(clock.slice(3))
  for (const [name, place, table] of places) {
    const times = table.split(' ').map(minutes)
    dates.forEach((date, i) => {
      const { sunrise, sunset } = sunMinutes('2026-' + date, place)
      const off = [sunrise - times[2 * i], sunset - times[2 * i + 1]]
      assert.ok(
        off.every((difference) => Math.abs(difference) <= 2),
        [name, date, off].join(' '),
      )
    })
  }
})

const at = (steps, hour) =>
  steps.find(({ from, to }) => hour >= from && hour < to)

test('A day’s prices follow the season, the weekday and the plan', () => {
  const bill = billOf('noSolar')
  const weekday = priceSteps(bill, '2026-07-07')
  const weekend = priceSteps(bill, '2026-07-11')
  assert.ok(at(weekday, 17).price > at(weekend, 17).price)
  assert.equal(at(weekday, 12).price, at(weekend, 12).price)
  // July 4 falls on a Saturday in 2026, and on a Sunday in 2027.
  const holiday = priceSteps(bill, '2027-07-05')
  assert.equal(at(holiday, 17).price, at(weekend, 17).price)
  const winter = priceSteps(bill, '2026-12-16')
  assert.deepEqual(
    winter.map(({ from, to, peak }) => [from, to, peak]),
    [
      [0, 8, false],
      [8, 16, false],
      [16, 21, true],
      [21, 24, false],
    ],
  )
  assert.ok(at(winter, 12).price < at(winter, 2).price)
  const short = priceSteps({ ...bill, plan: 'TOU-D-5-8PM' }, '2026-12-16')
  assert.equal(at(short, 16).peak, false)
  assert.equal(at(short, 17).peak, true)
})

test('Without a price, the day keeps its hours or shows nothing', () => {
  // Community power prints one season, and SCE's table can't fill the other.
  const other = priceSteps(billOf('community'), '2026-12-16')
  assert.equal(other.length, 4)
  assert.ok(other.every(({ price }) => price === undefined))
  assert.deepEqual(priceSteps(billOf('tiered'), '2026-12-16'), [])
})

test('Solar hours move with the clock', () => {
  const noon = Array.from({ length: 24 }, (_, hour) => (hour === 12 ? 0.5 : 0))
  const year = {
    monthly: Array(12).fill(100),
    typicalDays: Array(12).fill(noon),
  }
  const top = (date) => solarHours(date, 10, year).indexOf(2)
  assert.equal(top('2026-12-21'), 12)
  assert.equal(top('2026-06-21'), 13)
  // Both changes happen at 2 am, so the whole afternoon has the new time.
  assert.equal(top('2026-03-07'), 12)
  assert.equal(top('2026-03-08'), 13)
  assert.equal(top('2026-11-01'), 12)
})

test('A season opens its next solstice', () => {
  assert.equal(nextSolstice('2026-12-16', 'summer'), '2027-06-21')
  assert.equal(nextSolstice('2026-12-16', 'winter'), '2026-12-21')
  assert.equal(nextSolstice('2026-12-21', 'winter'), '2026-12-21')
})

test('The clock is California’s, wherever the browser is', () => {
  const time = californiaTime(new Date('2026-12-17T03:05Z'))
  assert.equal(time.date, '2026-12-16')
  assert.deepEqual([time.hour, time.minute], [19, 5])
})
