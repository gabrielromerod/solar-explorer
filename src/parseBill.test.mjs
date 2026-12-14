import { resolveBills } from './billQuestions.ts'
import { inspectBill } from './billFiles.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from './parseBill.ts'
import { homeSchema, documentRequest } from '../shared/contracts/bill.ts'
import { defaults, estimateCharging } from './charging.ts'
const bill = `Service address: 123 Sample Rd, Los Angeles CA 90012
Billing period: 05/01/26 to 05/31/26 Your rate: TOUD-4-9PM (SCE)
Amount due $119.80 Net kWh: 300 On peak 120 -20 100 Off peak 250 -50 200`
test('A complete bill maps to the shared home record and separates imports, exports and net', () => {
  const row = homeSchema.parse(parseBill(bill))
  assert.equal(row.zip, '90012')
  assert.equal(row.month, '2026-05')
  assert.equal(row.kwh, 370)
  assert.equal(row.peak, 120)
  assert.equal(row.exports, 70)
  assert.equal(row.net, 300)
  assert.equal(row.cost, 119.8)
  assert.equal(row.generation, undefined)
})
test('Incomplete readings do not invent grid purchases or service ZIP', () => {
  assert.equal(parseBill(bill.replace('300', '201')).kwh, undefined)
  assert.equal(parseBill('Mail checks to CA 90011').zip, '')
  assert.equal(homeSchema.safeParse(parseBill('')).success, false)
})
test('Handles other utility labels and zero cost', () => {
  const record = parseBill(
    'Service ZIP: 10001 Total consumption: 1,202 kWh Total due $0.00',
  )
  assert.equal(record.kwh, 1202)
  assert.equal(record.cost, 0)
  assert.equal(record.zip, '10001')
})
test('Cumulative settlement readings become monthly differences', () => {
  const row = parseBill(
    'Year-to-date kWh 01/01/2026 - 02/01/2026 $0.00 0.00 $0.00 0.00 -40 02/01/2026 - 03/01/2026 $0.00 0.00 $0.00 0.00 25',
  )
  assert.deepEqual(row.history, [
    { month: '2026-02', kwh: -40 },
    { month: '2026-03', kwh: 65 },
  ])
})
test('Reject malformed documents and more than ten photos', () => {
  assert.equal(documentRequest.safeParse({ pdf: 'bad!' }).success, false)
  assert.equal(
    documentRequest.safeParse({ images: Array(11).fill('aQ==') }).success,
    false,
  )
})
test('EV cost uses supplied rates', () => {
  const result = estimateCharging(defaults, { peak: 21, regular: 21 })
  assert.equal(result.selected.monthly, result.night.monthly)
})

test('Complete uploads skip editing, including zero amounts and multiple months', () => {
  const first = parseBill(bill)
  const second = { ...first, month: '2026-06', cost: 0 }
  const result = resolveBills([first, second], [])
  assert.equal(result.homes.length, 2)
  assert.equal(result.homes[1].cost, 0)
  assert.equal(result.homes[0].rate, 'TOUD-4-9PM')
})
test('Ask only for missing or inconsistent fields', () => {
  const row = parseBill(bill)
  const incomplete = { ...row, exports: undefined, periods: [] }
  for (const field of ['zip', 'month', 'kwh', 'cost', 'rate']) {
    assert.equal(
      resolveBills([{ ...incomplete, [field]: undefined }], []).question.field,
      field,
    )
  }
  assert.equal(resolveBills([row, row], []).question.index, 1)
  assert.equal(resolveBills([{ ...row, peak: 999 }], []).question.field, 'peak')
  assert.equal(resolveBills([{ ...row, rate: '' }], []).homes.length, 1)
})
test('A PDF at the limit gets one concise message without the filename', async () => {
  const file = new File([new Uint8Array(1000000)], 'long-document-name.pdf', {
    type: 'application/pdf',
  })
  assert.equal(await inspectBill(file), 'Upload a PDF under 1 MB.')
})
test('Pair seasonal energy charges only when both delivery and generation are known', () => {
  const row = parseBill(
    'Energy-Summer On peak 45 kWh x $0.32 Off peak 31 kWh x $0.24 Generation - On-Peak - Summer 45 kWh @ 0.25 Generation - Off-Peak - Winter 31 kWh @ 0.14',
  )
  assert.deepEqual(row.energyRates, [
    { season: 'Summer', period: 'on peak', delivery: 0.32, generation: 0.25 },
  ])
})
test('Photo text with a valid purchase total bypasses the kWh question', () => {
  for (const [text, value] of [
    ['Grid purchases (kWh): 370', 370],
    ['Electricity purchased: 0 kWh', 0],
    ['Imported from the grid 1,400.5 kWh', 1400.5],
  ]) {
    const photo = parseBill(
      'Service ZIP: 90012 Billing period: 06/01/26 to 06/30/26 Amount due $112.50 ' +
        text,
    )
    assert.equal(photo.kwh, value)
    assert.equal(
      resolveBills([{ ...photo, rate: undefined }], []).question.field,
      'rate',
    )
  }
})
test('Missing purchases require a question unless both net and exports are known', () => {
  const row = {
    ...parseBill(bill),
    kwh: undefined,
    net: -10,
    exports: undefined,
    periods: [],
  }
  assert.equal(resolveBills([row], []).question.field, 'kwh')
  const result = resolveBills(
    [{ ...row, net: 300, exports: 70, peakWindow: '', rate: 'TOU-D-4-9PM' }],
    [],
  )
  assert.equal(result.homes[0].kwh, 370)
  assert.equal(result.homes[0].peakWindow, '4–9 pm')
})
