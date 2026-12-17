import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../../shared/bill/parseBill.ts'
import { bills, textOf } from '../../shared/bill/samples.mjs'
import { notABill, sceOnly } from '../../shared/contracts/error.ts'
import { BillPhotoReader } from './BillPhotoReader.ts'

/** Makes a reader whose provider gives a fixed answer. */
function readerFor(t, answer, status = 200) {
  let reserved = 0
  const { mock } = t.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      {
        status: 'completed',
        output: [
          { type: 'reasoning' },
          { content: [{ type: 'output_text', text: JSON.stringify(answer) }] },
        ],
      },
      { status },
    ),
  )
  const reader = new BillPhotoReader({
    key: 'mock-key',
    reserve: async () => void reserved++,
  })
  return {
    mock,
    read: () => reader.read(['/9j/AA==', '/9j/AQ==']),
    reserved: () => reserved,
  }
}
const failureOf = (promise) =>
  promise.then(
    () => assert.fail('It should have failed'),
    ({ code, message, cause }) => ({ code, message, cause }),
  )

test('Photos and PDFs of one bill give the same reading', async (t) => {
  for (const name of ['noSolar', 'nem2', 'solarBilling', 'community']) {
    const { read, mock, reserved } = readerFor(t, {
      document: 'sce_bill',
      lines: bills[name],
    })
    assert.deepEqual(await read(), parseBill(textOf(name)))
    assert.equal(reserved(), 1)
    const [url, options] = mock.calls[0].arguments
    const body = JSON.parse(options.body)
    assert.equal(url, 'https://api.meta.ai/v1/responses')
    assert.equal(body.store, false)
    assert.equal(body.model, 'muse-ember-1.1')
    assert.equal(body.text.format.strict, true)
    assert.equal(body.input[0].content.length, 2)
    mock.restore()
  }
})

test('A total that doesn’t match its lines is dropped', async (t) => {
  const { read } = readerFor(t, {
    document: 'sce_bill',
    lines: bills.noSolar.map((line) =>
      line.replace('this month in kWh 812', 'this month in kWh 312'),
    ),
  })
  const bill = await read()
  assert.equal(bill.imports, undefined)
  assert.equal(bill.monthCost, undefined)
  assert.equal(bill.amountDue, 331.44)
})

test('Each kind of wrong document gets its own message', async (t) => {
  for (const [answer, code, message] of [
    [{ document: 'other_utility', lines: [] }, 'not_sce_bill', sceOnly],
    [{ document: 'not_a_bill', lines: [] }, 'not_sce_bill', notABill],
    [{ document: 'unreadable', lines: [] }, 'unreadable_bill'],
    [{ document: 'sce_bill', lines: ['Amount due $20.00'] }, 'unreadable_bill'],
  ]) {
    const { read, mock } = readerFor(t, answer)
    const failure = await failureOf(read())
    assert.equal(failure.code, code)
    if (message) assert.equal(failure.message, message)
    mock.restore()
  }
})

test('A provider failure is logged and never shown', async (t) => {
  const { read } = readerFor(t, { error: 'mock-key is over its quota' }, 429)
  const failure = await failureOf(read())
  assert.equal(failure.code, 'service_unavailable')
  assert.doesNotMatch(failure.message, /quota|429|key/)
  assert.match(failure.cause.message, /429/)
})
