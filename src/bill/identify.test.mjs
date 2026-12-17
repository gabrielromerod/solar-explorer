import assert from 'node:assert/strict'
import test from 'node:test'
import { sceOnly } from '../../shared/contracts/error.ts'
import { billProblems, identifyBill, isSceProvider } from './identify.ts'

// Synthetic documents. None of this text comes from a real customer.
const sce = `Southern California Edison Your electricity bill Amount due $119.80
  Service address: 1 Test Way, Corona, CA 92882 Billing period: 07/01/26 to 07/31/26
  Your rate: TOUD-4-9PM Total electricity you used this month in kWh 612`
const community = `Summary of your billing detail TOUD-4-9PM (SCE) Your rate: TOUD-4-9PM (SCE)
  DELIVERY SUPPLY/GENERATION Details of your new charges On peak 96 kWh x $0.32`
const sdge = `San Diego Gas & Electric Electric service Service address: 1 Test Way, San Diego, CA 92101
  Billing period: 10/01/26 to 10/31/26 Total usage: 402 kWh Total due: $188.10`
const lease = `Apartment lease agreement between the landlord and the tenant for twelve months.
  Rent is payable on the first day of each month.`

test('SCE bills are accepted, with or without a community provider', () => {
  assert.equal(identifyBill(sce), 'sce')
  assert.equal(identifyBill(community), 'sce')
})

test('Another utility gets the exact SCE only message', () => {
  assert.equal(identifyBill(sdge), 'other-utility')
  assert.equal(
    billProblems['other-utility'],
    'We currently support Southern California Edison only. More utilities are coming soon.',
  )
  assert.equal(sceOnly, billProblems['other-utility'])
})

test('Documents that only mention SCE or electricity are not bills', () => {
  assert.equal(identifyBill(lease), 'not-a-bill')
  assert.equal(
    identifyBill(
      lease + ' The tenant pays Southern California Edison for electricity.',
    ),
    'not-a-bill',
  )
  assert.equal(
    identifyBill(
      'Solar quote: this 6 kW system makes 9,600 kWh a year and replaces your Southern California Edison power.',
    ),
    'not-a-bill',
  )
})

test('A document without enough text is unreadable', () => {
  assert.equal(identifyBill(''), 'unreadable')
  assert.equal(identifyBill('SCE  12 kWh'), 'unreadable')
})

test('The photo reader must name SCE', () => {
  assert.equal(isSceProvider('Southern California Edison'), true)
  assert.equal(isSceProvider('SCE'), true)
  assert.equal(isSceProvider('San Diego Gas & Electric'), false)
  assert.equal(isSceProvider('SCEG'), false)
  assert.equal(isSceProvider(), false)
})
