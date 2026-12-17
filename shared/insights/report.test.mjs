import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../bill/parseBill.ts'
import { textOf } from '../bill/samples.mjs'
import { analysis } from '../contracts/analysis.ts'
import { billInsights, reportFor } from './report.ts'

const bill = parseBill(textOf('noSolar'))
test('W5 compares daily readings at the threshold in either direction', () => {
  const insights = (lastYear, thisYear) =>
    analysis.parse({
      insights: billInsights({ ...bill, dailyUse: { lastYear, thisYear } }),
    }).insights
  for (const [old, now] of [
    [100, 95],
    [100, 105],
  ])
    assert.equal(insights(old, now)[0].values.change, (now - old) / old)
  for (const [old, now] of [
    [100, 96],
    [100, 104],
    [0, 12],
    [10, -2],
  ])
    assert.deepEqual(insights(old, now), [])
  assert.deepEqual(billInsights({ ...bill, dailyUse: undefined }), [])
})

test('Prices never mix seasons or substitute a missing supplier price', () => {
  const row = (season, period, delivery) => ({
    season,
    period,
    delivery,
    generation: 0.1,
  })
  const periods = [
    row('summer', 'off-peak', 0.2),
    row('summer', 'on-peak', 0.4),
    row('winter', 'super-off-peak', 0.25),
    row('winter', 'mid-peak', 0.3),
  ]
  const read = () => reportFor({ ...bill, periods })
  assert.deepEqual(
    read().rates.map((r) => r.peak),
    [0.5, 0.4],
  )
  delete periods[0].generation
  assert.deepEqual(
    read().rates.map((r) => r.season),
    ['winter'],
  )
  periods.pop()
  assert.equal(read().advice, undefined)
  assert.equal(reportFor({ ...bill, plan: 'D' }).evening, undefined)
  assert.equal(reportFor({ ...bill, imports: 1 }).evening, undefined)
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
  assert.equal(reportFor(read('-$2.40')).credits[0].total.toFixed(2), '7.20')
  assert.deepEqual(reportFor(read('')).credits, [])
  assert.deepEqual(reportFor(read('-$9.99')).credits, [])
})
