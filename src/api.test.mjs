import assert from 'node:assert/strict'
import test from 'node:test'
import { z } from 'zod'
import { api } from './api.ts'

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
