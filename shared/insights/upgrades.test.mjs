import assert from 'node:assert/strict'
import test from 'node:test'
import { payment, payOff, steadyGrowth } from './finance.ts'
import { tariffPrices } from './home.ts'
import {
  answersWith,
  billOf,
  panels,
  production,
  solarWith,
} from './samples.mjs'
import {
  addedPanelSavings,
  batterySaving,
  compareUpgrades,
  netMeteringLimit,
} from './upgrades.ts'

const pricesOf = (plan) => ({
  summer: tariffPrices(plan, 'summer'),
  winter: tariffPrices(plan, 'winter'),
})
const steady = { low: steadyGrowth(0.04), high: steadyGrowth(0.04) }

// Section 6.3 of the plan: 8 kWh every evening, and 1 kW that makes 1,600 kWh.
// Each row is the first year, then cash, loan at 5.24%, loan at 11.90% and the
// highest lease payment, at 10, 15 and 20 years.
const example = [
  [
    'nem2',
    'panels',
    522,
    [2741, 1463, -461, 46],
    [6560, 5088, 2769, 48],
    [11034, 9562, 7244, 49],
  ],
  [
    'nem2',
    'battery',
    440,
    [-9320, -14790, -23026, 37],
    [-6552, -12852, -22778, 36],
    [-8216, -14517, -24442, 36],
  ],
  [
    'nem2',
    'both',
    962,
    [-6579, -13327, -23487, 83],
    [8, -7764, -20009, 84],
    [2818, -4954, -17199, 86],
  ],
  [
    'solar-billing',
    'panels',
    67,
    [-2650, -3928, -5852, 5],
    [-2343, -3815, -6134, 5],
    [-2048, -3519, -5838, 4],
  ],
  [
    'solar-billing',
    'battery',
    1310,
    [162, -5308, -13544, 109],
    [8392, 2092, -7834, 109],
    [12734, 6434, -3492, 108],
  ],
  [
    'solar-billing',
    'both',
    1377,
    [-2488, -9236, -19396, 114],
    [6049, -1724, -13968, 113],
    [10686, 2914, -9330, 113],
  ],
  [
    null,
    'battery',
    529,
    [-8355, -13825, -22061, 44],
    [-5031, -11331, -21257, 44],
    [-6084, -12384, -22310, 44],
  ],
]
test('The plan’s example comes out to the dollar', () => {
  for (const [version, id, firstYear, ...years] of example) {
    const prices = pricesOf(version === 'nem2' ? 'TOU-D-4-9PM' : 'TOU-D-PRIME')
    const storage = {
      firstYear: batterySaving({ summer: 8, winter: 8 }, prices, version),
      grows: true,
      wear: 0.02,
    }
    const savings = [
      ...(id === 'battery'
        ? []
        : addedPanelSavings({ summer: 640, winter: 960 }, prices, version)),
      ...(id === 'panels' ? [] : [storage]),
    ]
    const name = [version, id].join(' ')
    assert.equal(
      Math.round(savings.reduce((sum, each) => sum + each.firstYear, 0)),
      firstYear,
      name,
    )
    const results = payOff(
      {
        savings,
        panelPrice: id === 'battery' ? 0 : 3300,
        batteryPrice: id === 'panels' ? 0 : 14125,
      },
      steady,
    )
    assert.deepEqual(
      [10, 15, 20].map((year) => {
        const { cash, loan, leaseLimit } = results[year]
        return [cash.low, loan.high, loan.low, leaseLimit].map(Math.round)
      }),
      years,
      name,
    )
  }
})

test('The second battery counts only for the life it uses', () => {
  const offer = { savings: [], panelPrice: 0, batteryPrice: 15000 }
  const { 15: before, 20: after } = payOff(offer)
  assert.equal(before.cash.low, -15000)
  assert.equal(after.cash.low, -20000)
  // Panels last, so their price never comes back.
  const only = payOff({ savings: [], panelPrice: 3000, batteryPrice: 0 })
  assert.equal(only[20].cash.low, -3000)
})

test('A loan counts what is still owed', () => {
  const offer = {
    savings: [],
    panelPrice: 9000,
    batteryPrice: 0,
    loanRate: 0,
  }
  // Without interest, paying and owing always add up to the price.
  for (const { loan } of Object.values(payOff(offer)))
    assert.ok(Math.abs(loan.low + 9000) < 1e-6 && loan.low === loan.high)
  assert.equal(payment(9000, 0, 15), 50)
})

const compare = (bill, answers, quotes, changes) =>
  compareUpgrades(
    { bill, earlierBills: [], answers, production, ...changes },
    quotes,
  )
const ids = (upgrades) => upgrades.map(({ id }) => id)

test('Each home compares the upgrades it could make', () => {
  const summer = billOf('noSolar')
  const selling = billOf('solarBilling')
  const all = ['panels', 'battery', 'both']
  assert.deepEqual(ids(compare(selling, solarWith())), all)
  assert.deepEqual(ids(compare(summer, answersWith())), all)
  const owner = solarWith({ habits: { battery: true } })
  assert.deepEqual(ids(compare(selling, owner)), ['panels'])
  assert.deepEqual(
    ids(compare(selling, solarWith(), {}, { production: undefined })),
    ['battery'],
  )
  // A bill without purchases by period can't say what a battery would cover.
  assert.deepEqual(ids(compare(billOf('nem1', { periods: [] }), solarWith())), [
    'panels',
  ])
  assert.deepEqual(compare(billOf('tiered'), solarWith()), [])
})

test('Net metering caps the panels, and a surplus lowers their value', () => {
  assert.equal(netMeteringLimit(4), 1)
  assert.equal(netMeteringLimit(20), 2)
  const bill = billOf('nem2', { yearToDateNet: 900 })
  const [open] = compare(bill, solarWith())
  assert.equal(open.kilowatts, 1)
  assert.ok(open.notes.includes('year-unknown'))
  const [surplus] = compare(billOf('nem2'), solarWith())
  assert.ok(Math.abs(surplus.firstYear - 1630 * 0.01943) < 1e-6)
  // A year of 800 kWh still bought leaves room for 800 of the 1,630 made.
  const history = Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    net: 800 / 12,
  }))
  const [part] = compare({ ...bill, history }, solarWith())
  assert.ok(part.firstYear > surplus.firstYear)
  assert.ok(part.firstYear < open.firstYear)
  const [large] = compare(bill, solarWith({ panelEstimate: panels(60) }))
  assert.ok(Math.abs(large.kilowatts - 2.4) < 1e-9)
})

test('A battery covers its size at most, and buys what the sun can’t give', () => {
  const prices = pricesOf('TOU-D-PRIME')
  const saving = (kwh, ...rest) =>
    batterySaving({ summer: kwh, winter: kwh }, prices, ...rest)
  assert.equal(saving(40, 'solar-billing'), saving(12.5, 'solar-billing'))
  assert.equal(saving(0, 'solar-billing'), 0)
  const dark = saving(8, 'solar-billing', { summer: 0, winter: 0 })
  assert.ok(Math.abs(dark - saving(8, null)) < 1e-9)
  assert.ok(dark < saving(8, 'solar-billing'))
})

test('A person’s own quotes replace the usual prices', () => {
  const bill = billOf('solarBilling')
  const usual = compare(bill, solarWith())
  const quoted = compare(bill, solarWith(), {
    battery: 10000,
    loanRate: 0.07,
    leases: { battery: 60 },
  })
  const [panelsOnly, storage, both] = quoted
  assert.equal(usual[1].price, 14125)
  assert.equal(storage.price, 10000)
  assert.equal(both.price, 10000 + 3300)
  assert.deepEqual(
    quoted.map(({ quoted }) => quoted),
    [false, true, false],
  )
  const gain = storage.results[10].cash.low - usual[1].results[10].cash.low
  assert.ok(Math.abs(gain - 4125) < 1e-6)
  assert.ok(storage.results[10].lease)
  assert.equal(panelsOnly.results[10].lease, undefined)
  // One rate leaves only the spread from future prices.
  const spread = ({ low, high }) => high - low
  const { loan, cash } = storage.results[10]
  assert.ok(Math.abs(spread(loan) - spread(cash)) < 1e-6)
})
