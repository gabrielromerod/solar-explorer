import assert from 'node:assert/strict'
import test from 'node:test'
import { decideProgram, noApproval } from './nem.ts'

const decide = (answers) => decideProgram({ ...noApproval, ...answers })

test('The approval date decides the credit rules', () => {
  assert.equal(decide({}), null)
  assert.deepEqual(decide({ approved: 'before-2017' }), {
    version: 'nem1',
    decidedBy: 'answer',
  })
  assert.equal(decide({ approved: '2017-2023' }).version, 'nem2')
  assert.equal(decide({ approved: 'after-2023' }), null)
  assert.equal(
    decide({ approved: 'after-2023', appliedInTime: true }).version,
    'nem2',
  )
  assert.equal(
    decide({ approved: 'after-2023', appliedInTime: false }).version,
    'solar-billing',
  )
})

test('Not sure always ends in an answer, and a guess is marked as assumed', () => {
  const unsure = (movedInFirst, livedHereSince) =>
    decide({ approved: 'unsure', movedInFirst, livedHereSince })
  assert.equal(unsure(null, null), null)
  assert.equal(unsure(true, null), null)
  const results = [true, false].flatMap((first) =>
    ['before-2017', '2017-2023', 'after-2023'].map((since) => {
      const { version, decidedBy } = unsure(first, since)
      return [first, since, version, decidedBy].join(' ')
    }),
  )
  assert.deepEqual(results, [
    'true before-2017 nem2 assumed',
    'true 2017-2023 nem2 assumed',
    'true after-2023 solar-billing answer',
    'false before-2017 nem1 answer',
    'false 2017-2023 nem2 assumed',
    'false after-2023 nem2 assumed',
  ])
})
