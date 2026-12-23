import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { apiError } from '../shared/contracts/error.ts'
import { testPath } from '../shared/contracts/account.ts'
import { homesPath } from '../shared/contracts/home.ts'
import { isolateMongo } from './testDatabase.mjs'

test('Every API failure has one shape and never shows its cause', async (t) => {
  const cleanup = isolateMongo(true)
  const origin = 'http://localhost:5173'
  Object.assign(process.env, {
    NODE_ENV: 'test',
    BETTER_AUTH_URL: origin,
    RESEND_API_KEY: '',
    MAIL_FROM: '',
    META_API_KEY: '',
  })
  const { createApp } = await import('./app.ts')
  const { closeDatabase } = await import('./store.ts')
  const { AppError, sendError } = await import('./errors.ts')
  const server = createApp().listen(0, '127.0.0.1')
  t.after(async () => {
    server.close()
    await closeDatabase()
    await cleanup()
  })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const failure = async (path, options) => {
    const response = await fetch(url + path, options)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return [response.status, apiError.parse(await response.json()).code]
  }
  const post = (headers, body = '{}') => ({
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  })

  assert.deepEqual(await failure('/api/nothing'), [404, 'not_found'])
  assert.deepEqual(await failure('/api/nothing', post({ origin })), [
    404,
    'not_found',
  ])
  assert.deepEqual(await failure(testPath, post({})), [400, 'invalid_request'])
  assert.deepEqual(
    await failure(testPath, post({ origin: 'https://evil.example' })),
    [400, 'invalid_request'],
  )
  assert.deepEqual(
    await failure(homesPath, { ...post({ origin }), method: 'PUT' }),
    [401, 'signed_out'],
  )
  assert.deepEqual(await failure('/api/bills/photo', post({ origin }, '{')), [
    400,
    'invalid_request',
  ])

  assert.deepEqual(
    await failure(
      '/api/bills/photo',
      post({ origin }, JSON.stringify({ images: ['/9j/AA=='] })),
    ),
    [503, 'service_unavailable'],
  )
  assert.deepEqual(
    await failure(
      '/api/analysis',
      post({ origin }, JSON.stringify({ bill: { issuer: 'PG&E' } })),
    ),
    [422, 'not_sce_bill'],
  )

  assert.deepEqual(
    await failure(
      '/api/analysis',
      post({ origin }, JSON.stringify({ bill: {} })),
    ),
    [400, 'invalid_request'],
  )
  assert.deepEqual(
    await failure(
      '/api/address',
      post({ origin }, JSON.stringify({ address: 'a'.repeat(5000) })),
    ),
    [400, 'invalid_request'],
  )

  const logged = t.mock.method(console, 'error', () => {})
  const sent = {}
  const response = {
    status: (code) => Object.assign(response, { code }),
    set: () => response,
    json: (body) => Object.assign(sent, body),
  }
  sendError(
    Error('key sk-123 refused'),
    { method: 'GET', path: '/x' },
    response,
  )
  assert.equal(response.code, 500)
  assert.equal(sent.code, 'unexpected')
  assert.doesNotMatch(JSON.stringify(sent), /sk-123/)
  assert.equal(logged.mock.callCount(), 1)
  assert.doesNotMatch(JSON.stringify(logged.mock.calls[0].arguments), /sk-123/)
  sendError(
    { status: 403, detail: 'provider-only' },
    { method: 'POST', path: '/private-value' },
    response,
  )
  assert.equal(response.code, 500)
  assert.doesNotMatch(
    JSON.stringify(logged.mock.calls[1].arguments),
    /private-value|provider-only/,
  )
  assert.equal(new AppError('guest_limit').code, 'guest_limit')
})
