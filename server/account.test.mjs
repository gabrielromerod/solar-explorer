import { isolateMongo } from './testDatabase.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { once } from 'node:events'
import {
  profilePath,
  profileSchema,
  testPath,
} from '../shared/contracts/profile.ts'

test('Email sign-in verifies a single-use link and creates a private profile without sending mail', async (t) => {
  const cleanup = isolateMongo(false)
  const dir = mkdtempSync(join(tmpdir(), 'solar-auth-'))
  const origin = 'https://solar.example.com'
  Object.assign(process.env, {
    NODE_ENV: 'production',
    SOLAR_DATA_DIR: dir,
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    BETTER_AUTH_URL: origin,
    RESEND_API_KEY: 'mock',
    MAIL_FROM: 'test@example.com',
  })
  const request = globalThis.fetch
  let link
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.resend.com/emails')
    const email = JSON.parse(options.body)
    assert.deepEqual(email.to, ['reader@example.com'])
    link = new URL(email.text.split(' ').at(-1))
    return Response.json({ id: 'test' })
  })
  const { accounts, closeDatabase } = await import('./account.ts')
  const app = express()
  accounts(app)
  const server = app.listen(0, '127.0.0.1')
  t.after(async () => {
    await closeDatabase()
    await cleanup()
    server.close()
    rmSync(dir, { force: true, recursive: true })
  })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const post = {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
    },
    body: JSON.stringify({
      email: 'reader@example.com',
      callbackURL: '/signed-in',
    }),
  }
  assert.equal((await request(url + testPath, post)).status, 404)
  assert.equal(
    (await request(url + '/api/auth/sign-in/magic-link', post)).status,
    200,
  )
  assert.equal(link.origin, origin)
  const verify = () =>
    request(url + link.pathname + link.search, {
      redirect: 'manual',
      headers: { 'x-forwarded-for': '192.0.2.1' },
    })
  const response = await verify()
  assert.equal(response.status, 302)
  const cookie = response.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  const profile = await request(url + profilePath, {
    headers: { cookie, 'x-forwarded-for': '192.0.2.1' },
  })
  assert.equal(
    profileSchema.parse(await profile.json()).email,
    'reader@example.com',
  )
  const repeated = await verify()
  assert.ok(
    repeated.headers.get('location')?.includes('error') ||
      repeated.status >= 400,
  )
})
