import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../bill/parseBill.ts'
import { textOf } from '../bill/samples.mjs'
import { eveningShare } from './bill.ts'

test('The evening share needs purchases for every period', () => {
  const share = (name) => eveningShare(parseBill(textOf(name)))
  assert.equal(share('noSolar'), (222 + 90) / 812)
  assert.equal(share('nem2'), 96 / 286)
  assert.equal(share('tiered'), undefined)
  const bill = parseBill(textOf('nem2'))
  delete bill.periods[0].imports
  assert.equal(eveningShare(bill), undefined)
  assert.equal(eveningShare({ ...bill, periods: [] }), undefined)
})
