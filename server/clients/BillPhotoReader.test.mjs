import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../../shared/bill/parseBill.ts'
import { bills, textOf } from '../../shared/bill/samples.mjs'
import { notABill, sceOnly } from '../../shared/contracts/error.ts'
import { BillPhotoReader } from './BillPhotoReader.ts'

/** Makes a reader whose provider gives a fixed answer. */
function readerFor(t, answer) {
  let reserved = 0
  const { mock } = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      status: 'completed',
      output: [
        { type: 'reasoning' },
        { content: [{ type: 'output_text', text: JSON.stringify(answer) }] },
      ],
    }),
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
  const error = {
    type: 'authentication_error',
    code: 'invalid_api_key',
    message: 'mock-key is blocked',
  }
  const { read, mock } = readerFor(t, {})
  mock.mockImplementation(async () => Response.json({ error }, { status: 401 }))
  const failure = await failureOf(read())
  assert.equal(failure.code, 'service_unavailable')
  assert.doesNotMatch(failure.message, /blocked|401|key/)
  assert.match(failure.cause.message, /401, authentication_error, invalid_api/)
  assert.equal(mock.callCount(), 1)
})

test('Temporary failures are tried again, and every try is counted', async (t) => {
  const refusal = (status, wait) =>
    Response.json(
      { error: { message: 'Try later' } },
      { status, headers: wait ? { 'retry-after': wait } : {} },
    )
  const { read, mock, reserved } = readerFor(t, {
    document: 'sce_bill',
    lines: bills.noSolar,
  })
  mock.mockImplementationOnce(async () => refusal(429, '0'), 0)
  mock.mockImplementationOnce(async () => refusal(503), 1)
  assert.deepEqual(await read(), parseBill(textOf('noSolar')))
  assert.equal(reserved(), 3)

  // Nobody waits a minute, and a timeout would only happen again.
  for (const answer of [refusal(503, '60'), refusal(504)]) {
    const before = mock.callCount()
    mock.mockImplementationOnce(async () => answer, before)
    assert.equal((await failureOf(read())).code, 'service_unavailable')
    assert.equal(mock.callCount(), before + 1)
  }
})

test('A cut-off answer is our problem, not the photo’s', async (t) => {
  const { read, mock } = readerFor(t, {})
  mock.mockImplementation(async () =>
    Response.json({ status: 'incomplete', output: [] }),
  )
  assert.equal((await failureOf(read())).code, 'service_unavailable')
  mock.mockImplementation(async () =>
    Response.json({
      status: 'completed',
      output: [{ content: [{ type: 'refusal', refusal: 'No' }] }],
    }),
  )
  assert.equal((await failureOf(read())).code, 'unreadable_bill')
})
