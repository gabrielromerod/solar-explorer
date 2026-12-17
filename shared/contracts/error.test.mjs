import assert from 'node:assert/strict'
import test from 'node:test'
import { apiError, failures, limitMessage } from './error.ts'

test('Every failure fits the one error contract', () => {
  for (const [code, { message, retryable, status }] of Object.entries(
    failures,
  )) {
    assert.ok(apiError.safeParse({ code, message, retryable }).success)
    assert.ok(status >= 400 && status < 600)
  }
  const failure = { code: 'unexpected', message: 'No', retryable: true }
  assert.equal(apiError.safeParse({ ...failure, code: 'odd' }).success, false)
  assert.equal(
    apiError.safeParse({ ...failure, stack: 'secret' }).success,
    false,
  )
})

test('A limit says when to come back in the largest useful unit', () => {
  assert.match(limitMessage(20), /in 1 minute\.$/)
  assert.match(limitMessage(1500), /in 25 minutes\.$/)
  assert.match(limitMessage(10000), /in 3 hours\.$/)
  assert.match(limitMessage(700000), /in 9 days\.$/)
})
