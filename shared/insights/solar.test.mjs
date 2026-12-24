import assert from 'node:assert/strict'
import test from 'node:test'
import { billOf, production } from './samples.mjs'
import { billOutput, kilowattsOf, monthOutput } from './solar.ts'

test('Panels make their size times what 1 kW makes that month', () => {
  const perKilowatt = [90, 100, 130, 150, 160, 160, 165, 160, 140, 120, 95, 85]
  // 18 panels of 400 W are 7.2 kW, and July gives 165 kWh for each.
  assert.equal(monthOutput(18, perKilowatt, 7), 1188)
  assert.equal(monthOutput(1, perKilowatt, 1), 36)
  assert.equal(monthOutput(0, perKilowatt, 12), 0)
})

test('Solar estimates prorate monthly totals by calendar days on the bill', () => {
  const panels = 10
  const monthly = [310, 290, 620, 0, 0, 600, 930, 0, 0, 0, 0, 620].map(
    (total) => total / kilowattsOf(panels),
  )
  const output = (startsOn, endsOn) =>
    billOutput({ ...billOf('nem2'), startsOn, endsOn }, panels, {
      ...production,
      monthly,
    })

  assert.equal(output('2026-06-22', '2026-07-21'), 810)
  assert.equal(output('2026-12-31', '2027-01-01'), 30)
  assert.equal(output('2026-07-31', '2026-07-31'), 30)
  assert.equal(output('2028-02-29', '2028-02-29'), 10)
  assert.equal(output('2028-02-01', '2028-02-29'), 290)
  assert.equal(output('2028-02-29', '2028-03-01'), 30)
})
