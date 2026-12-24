import assert from 'node:assert/strict'
import test from 'node:test'
import { sourceSchema } from '../contracts/analysis.ts'
import { outdated } from './age.ts'
import * as assumptions from './assumptions.ts'
import * as sce from './sce.ts'

test('Every price and assumption has a source and a date', () => {
  const { touSource, timePrices, ...tables } = sce
  const { planning, ...outside } = assumptions
  sourceSchema.parse(touSource)
  assert.equal(Object.keys(timePrices).length, 3)
  assert.ok(planning.checkedDate)
  for (const [name, table] of Object.entries({
    ...tables,
    ...outside.loads,
    ...outside,
  })) {
    if (name === 'loads') continue
    const sources = Object.entries(table).filter(([key]) =>
      /source$/i.test(key),
    )
    assert.ok(sources.length, name + ' has no source')
    for (const [, source] of sources) sourceSchema.parse(source)
  }
})

test('Evening power is the most expensive on every plan', () => {
  for (const { summer, winter } of Object.values(sce.timePrices)) {
    assert.ok(summer.weekdayPeak > summer.weekendPeak)
    assert.ok(summer.weekendPeak > summer.other)
    assert.ok(winter.evening > winter.night && winter.night > winter.day)
  }
})

test('A table over 120 days old is named once', () => {
  const tables = { ...sce, ...assumptions }
  assert.deepEqual(outdated(tables, new Date('2027-04-14')), [])
  const old = outdated(tables, new Date('2027-04-16'))
  assert.ok(old.includes('SCE Schedule TOU-D'))
  assert.ok(old.includes('planning'))
  assert.equal(new Set(old).size, old.length)
})
