import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { isolateMongo } from './testDatabase.mjs'
import { billPhotoPath } from '../shared/contracts/bill.ts'

test('Production blocks paid image reads before parsing, even with a key', async (t) => {
  const cleanup = isolateMongo(false)
  const origin = 'https://solar.example.com'
  Object.assign(process.env, {
    NODE_ENV: 'production',
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID(),
    RESEND_API_KEY: 'mock',
    MAIL_FROM: 'test@example.com',
    META_API_KEY: 'mock',
    PVWATTS_API_KEY: 'mock',
  })
  t.after(cleanup)
  const { closeDatabase } = await import('./store.ts')
  t.after(closeDatabase)
  const { createApp } = await import('./app.ts')
  const { photoReader } = await import('./providers.ts')
  assert.equal(photoReader.available, false)
  const server = createApp().listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const result = await fetch(url + billPhotoPath, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{',
  })
  assert.equal(result.status, 503)
  assert.equal((await result.json()).code, 'service_unavailable')
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.equal(result.headers.get('set-cookie'), null)
})
