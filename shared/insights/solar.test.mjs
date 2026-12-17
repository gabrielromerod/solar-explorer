import assert from 'node:assert/strict'
import test from 'node:test'
import { monthOutput } from './solar.ts'

test('Panels make their size times what 1 kW makes that month', () => {
  const perKilowatt = [90, 100, 130, 150, 160, 160, 165, 160, 140, 120, 95, 85]
  // 18 panels of 400 W are 7.2 kW, and July gives 165 kWh for each.
  assert.equal(monthOutput(18, perKilowatt, 7), 1188)
  assert.equal(monthOutput(1, perKilowatt, 1), 36)
  assert.equal(monthOutput(0, perKilowatt, 12), 0)
})
