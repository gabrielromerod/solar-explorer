import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectBill } from '../../src/bill/billFiles.ts'
import { identifyBill } from './identify.ts'
import { parseBill, planOf } from './parseBill.ts'
import { address, bills, textOf } from './samples.mjs'

const read = (name) => parseBill(textOf(name))
const period = (bill, name) => bill.periods.find((row) => row.period === name)
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.02, `${actual} is not ${expected}`)

test('Every synthetic SCE bill is recognized and read', () => {
  for (const name of Object.keys(bills)) {
    if (name === 'otherUtility' || name === 'lease') continue
    assert.equal(identifyBill(textOf(name)), 'sce', name)
    const bill = read(name)
    assert.ok(bill, name)
    assert.equal(bill.address, address, name)
    assert.equal(bill.zip, '92562', name)
    assert.equal(bill.dueOn, '2026-11-02', name)
    assert.ok(bill.periods.length >= 2, name)
    assert.ok(bill.monthCost, name)
  }
})

test('A standard bill keeps delivery, generation and surcharges apart', () => {
  const bill = read('noSolar')
  assert.equal(bill.startsOn, '2026-07-01')
  assert.equal(bill.endsOn, '2026-07-30')
  assert.equal(bill.plan, 'TOU-D-4-9PM')
  assert.deepEqual(period(bill, 'on-peak'), {
    season: 'summer',
    period: 'on-peak',
    imports: 222,
    delivery: 0.391,
    generation: 0.20086,
  })
  assert.equal(bill.imports, 812)
  assert.equal(bill.amountDue, 331.44)
  assert.equal(bill.baselineCredit, 0.091)
  near(bill.surcharge, 0.0121)
  assert.equal(bill.dailyCharge, 0.794)
  assert.deepEqual(bill.dailyUse, { lastYear: 28, thisYear: 27.06 })
  // Fixed charges and taxes are not part of the electricity cost.
  near(bill.monthCost, 239.73 + 98.03 + 9.83 - 27.3)
  assert.equal(bill.solar, false)
  assert.equal(bill.discounted, false)
})

test('NEM 1 is solar, but its version waits for the approval date', () => {
  const bill = read('nem1')
  assert.equal(bill.solar, true)
  assert.equal(bill.program, undefined)
  assert.equal(bill.net, 84)
  assert.equal(bill.imports, 286)
  assert.equal(bill.exports, 202)
  assert.deepEqual(period(bill, 'mid-peak'), {
    season: 'winter',
    period: 'mid-peak',
    net: 82,
    imports: 96,
    exports: 14,
    delivery: 0.332,
    generation: 0.1749,
  })
  assert.equal(bill.yearToDateNet, -240)
})

test('NEM 2 is known by the charges its credits can’t cover', () => {
  const bill = read('nem2')
  assert.equal(bill.program, 'nem2')
  near(bill.nonbypassable, 0.0268)
  near(bill.surcharge, 0.0062)
  near(bill.monthCost, read('nem1').monthCost + 286 * 0.02681)
})

test('A bill that lists its charges twice counts them once', () => {
  const text = textOf('nem1')
  const tracked = text.slice(text.indexOf('Details of your tracked'))
  assert.equal(
    parseBill(text + ' ' + tracked).monthCost,
    parseBill(text).monthCost,
  )
})

test('The Solar Billing Plan credits lower the cost of the month', () => {
  const bill = read('solarBilling')
  assert.equal(bill.program, 'solar-billing')
  assert.equal(bill.exports, 442)
  assert.equal(bill.imports, 812)
  near(bill.exportCredit, 0.0833)
  near(bill.monthCost, read('noSolar').monthCost - 442 * 0.08328)
})

test('Notices about solar plans and discounts change nothing', () => {
  const bill = read('noSolar')
  assert.equal(bill.solar, false)
  assert.equal(bill.program, undefined)
  // Since June 2026 every solar bill mentions the other plans.
  assert.equal(read('nem2').program, 'nem2')
})

test('Community power takes generation only from the supply page', () => {
  const bill = read('community')
  assert.equal(bill.community, 'SAMPLE COMMUNITY POWER')
  assert.equal(bill.plan, 'TOU-D-4-9PM')
  assert.equal(period(bill, 'on-peak').generation, 0.18)
  // This line prints no price, so it comes from the amount.
  near(period(bill, 'mid-peak').generation, 0.11)
  assert.equal(period(bill, 'off-peak').generation, 0.07)
  near(bill.surcharge, 0.0028)
})

test('A settlement stays out of the cost of the month', () => {
  const bill = read('settlement')
  assert.equal(bill.amountDue, 883.2)
  assert.equal(bill.monthCost, read('nem2').monthCost)
  assert.deepEqual(bill.otherAmounts, [
    { kind: 'past-balance', amount: 12.5 },
    { kind: 'settlement', amount: 842 },
  ])
  const unclear = parseBill(
    textOf('nem2') + ' This is your annual settlement bill',
  )
  assert.deepEqual(unclear.otherAmounts, [{ kind: 'settlement' }])
})

test('CARE and tiered bills are read', () => {
  const care = read('care')
  assert.equal(care.discounted, true)
  assert.equal(care.plan, 'TOU-D-4-9PM')
  near(care.monthCost, read('noSolar').monthCost - 74.1)
  const tiered = read('tiered')
  assert.equal(tiered.plan, 'D')
  assert.equal(period(tiered, 'tier-1').imports, 400)
  assert.equal(period(tiered, 'tier-2').delivery, 0.291)
})

test('A price change in the middle of a bill gives the average price', () => {
  const lines = (kwh, price) =>
    `${kwh} kWh x $${price.toFixed(5)} $${(kwh * price).toFixed(2)}`
  const bill = parseBill(
    `Billing period: 06/22/26 to 07/21/26 Delivery charges Energy-Summer On peak ${lines(100, 0.3)} On peak ${lines(300, 0.4)} Generation charges Energy-Summer On peak ${lines(100, 0.2)} On peak ${lines(300, 0.2)}`,
  )
  assert.equal(bill.periods.length, 1)
  near(bill.periods[0].delivery, 0.375)
  assert.equal(bill.periods[0].imports, 400)
})

test('Values that don’t add up are left out, not guessed', () => {
  const broken = textOf('noSolar').replace('$86.80', '$68.80')
  assert.notEqual(broken, textOf('noSolar'))
  assert.equal(parseBill(broken).monthCost, undefined)
  const mismatch = parseBill(
    textOf('noSolar').replace('this month in kWh 812', 'this month in kWh 700'),
  )
  assert.equal(mismatch.imports, undefined)
  assert.equal(mismatch.monthCost, undefined)
  assert.equal(period(mismatch, 'on-peak').imports, undefined)
  assert.equal(period(mismatch, 'on-peak').delivery, 0.391)
  assert.equal(parseBill(textOf('lease')), null)
})

test('Yearly running totals become monthly use', () => {
  const bill = parseBill(
    textOf('nem1') +
      ' Year-to-date kWh 01/01/2026 - 02/01/2026 $0.00 0.00 $0.00 0.00 -40 02/01/2026 - 03/01/2026 $0.00 0.00 $0.00 0.00 25',
  )
  assert.deepEqual(bill.history, [
    { month: '2026-02', net: -40 },
    { month: '2026-03', net: 65 },
  ])
})

test('Plan names are recognized in every spelling', () => {
  for (const [printed, plan] of [
    ['TOUD-4-9PM', 'TOU-D-4-9PM'],
    ['TOU-D-4-9PM', 'TOU-D-4-9PM'],
    ['TOUD-4-9PM-CARE', 'TOU-D-4-9PM'],
    ['TD49', 'TOU-D-4-9PM'],
    ['TOUD-5-8PM', 'TOU-D-5-8PM'],
    ['TOU-D-PRIME', 'TOU-D-PRIME'],
    ['D-CARE', 'D'],
    ['TOU-D-A', undefined],
    ['', undefined],
  ])
    assert.equal(planOf(printed), plan, printed)
})

test('A PDF at the limit gets one concise message without the filename', async () => {
  const file = new File([new Uint8Array(1000000)], 'long-document-name.pdf', {
    type: 'application/pdf',
  })
  assert.equal(await inspectBill(file), 'Upload a PDF under 1 MB.')
})
