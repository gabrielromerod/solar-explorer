import assert from 'node:assert/strict'
import test from 'node:test'
import { z } from 'zod'
import { api, AppError, retryQuery, userMessage } from './api.ts'

const schema = z.strictObject({ ok: z.boolean() })
const answer = (t, response) =>
  t.mock.method(globalThis, 'fetch', async () => {
    if (response instanceof Error) throw response
    return response
  })
const codeOf = (promise) =>
  promise.then(
    () => 'ok',
    (error) => (error instanceof DOMException ? error.name : error.code),
  )

test('A request sends JSON and returns a checked answer', async (t) => {
  const { mock } = answer(t, Response.json({ ok: true }))
  assert.deepEqual(await api.request('/api/x', schema, { body: { a: 1 } }), {
    ok: true,
  })
  const [path, options] = mock.calls[0].arguments
  assert.equal(path, '/api/x')
  assert.equal(options.method, 'POST')
  assert.equal(options.body, '{"a":1}')
})

test('Our errors keep their message, and others become a known failure', async (t) => {
  const cases = [
    [
      Response.json(
        { code: 'guest_limit', message: 'Sign up', retryable: false },
        { status: 403 },
      ),
      'guest_limit',
    ],
    [
      Response.json({ message: 'slow down' }, { status: 429 }),
      'too_many_requests',
    ],
    [new Response('<html>', { status: 502 }), 'unexpected'],
    [Response.json({ ok: 'yes' }), 'unexpected'],
    [new TypeError('Failed to fetch'), 'service_unavailable'],
  ]
  for (const [response, code] of cases) {
    const { mock } = answer(t, response)
    assert.equal(await codeOf(api.request('/api/x', schema)), code)
    mock.restore()
  }
})

test('A canceled request is not reported as a failure', async (t) => {
  answer(t, new TypeError('stopped'))
  const signal = AbortSignal.abort()
  assert.equal(
    await codeOf(api.request('/api/x', schema, { signal })),
    'AbortError',
  )
})

test('Malformed JSON preserves HTTP failures and never passes as success', async (t) => {
  for (const [status, code] of [
    [200, 'unexpected'],
    [401, 'signed_out'],
    [429, 'too_many_requests'],
  ]) {
    const { mock } = answer(
      t,
      new Response('{', {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    await assert.rejects(api.request('/api/x', z.unknown()), { code })
    mock.restore()
  }
})

test('HTTP status and the shared policy govern recovery', async (t) => {
  const body = {
    code: 'too_many_requests',
    message: 'Wait',
    retryable: true,
    retryAfter: 60,
  }
  for (const [status, expected] of [
    [401, { code: 'signed_out', retryable: false }],
    [429, body],
  ]) {
    const { mock } = answer(t, Response.json(body, { status }))
    await assert.rejects(api.request('/api/x', schema), expected)
    mock.restore()
  }
})

test('Automatic retries respect rate limits, cancellation and retry delays', () => {
  assert.equal(retryQuery(0, new AppError('service_unavailable')), true)
  assert.equal(retryQuery(2, new AppError('service_unavailable')), false)
  for (const error of [
    new AppError('too_many_requests'),
    new AppError('service_unavailable', { retryAfter: 30 }),
    new AppError('signed_out'),
    AbortSignal.abort().reason,
  ])
    assert.equal(retryQuery(0, error), false)
})

test('Only public application messages reach the page', () => {
  const error = new AppError('not_found', { message: 'Choose another home.' })
  assert.equal(userMessage(error), error.message)
  assert.equal(
    userMessage(Error('private')),
    new AppError('unexpected').message,
  )
  assert.equal(userMessage(null), new AppError('unexpected').message)
})
