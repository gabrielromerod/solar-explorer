import assert from 'node:assert/strict'
import test from 'node:test'
import { solarOnBill } from './solar.ts'

test('The bill reveals solar and its credit rules', () => {
  const exports = { exports: 270 }
  assert.deepEqual(
    solarOnBill('Net Energy Metering (NEM) Nonbypassable charges', exports),
    { hasSolar: true, program: 'nem2' },
  )
  assert.deepEqual(solarOnBill('Solar Billing Plan', exports), {
    hasSolar: true,
    program: 'solar-billing',
  })
  // Without nonbypassable charges it may be NEM 1, so the app asks for the date.
  assert.deepEqual(solarOnBill('Net Energy Metering (NEM)', exports), {
    hasSolar: true,
    program: null,
  })
})

test('A notice about solar does not mean the home has it', () => {
  assert.deepEqual(
    solarOnBill('Learn about the Solar Billing Plan and NEM 2.0', {}),
    { hasSolar: false, program: null },
  )
})
