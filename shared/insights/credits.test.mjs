import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../bill/parseBill.ts'
import { printedCredits } from './credits.ts'
import { pricesOn } from './home.ts'
import { billOf } from './samples.mjs'

test('A missing supplier price is never filled from another season', () => {
  const bill = billOf('community')
  assert.ok(pricesOn(bill, 'summer').printed)
  assert.equal(pricesOn(bill, 'winter'), undefined)
  const periods = bill.periods.map((row, i) =>
    i ? row : { ...row, generation: undefined },
  )
  assert.equal(pricesOn({ ...bill, periods }, 'summer'), undefined)
})

test('Credits are only the printed negative rows and repeated delivery lines count once', () => {
  const delivery =
    'Delivery charges Energy - Winter Super off peak -20 kWh x $0.24000 -$4.80'
  const read = (extra) =>
    parseBill(
      'Billing period: 01/01/26 to 01/31/26 Details of your tracked charges ' +
        delivery +
        ' ' +
        delivery +
        ' SUPPLY/GENERATION Local Power supplies your electricity Generation - Super OfPk - Winter -20 kWh @ 0.12000 ' +
        extra,
    )
  assert.equal(printedCredits(read('-$2.40'))[0].total.toFixed(2), '7.20')
  assert.deepEqual(printedCredits(read('')), [])
  assert.deepEqual(printedCredits(read('-$9.99')), [])
})
