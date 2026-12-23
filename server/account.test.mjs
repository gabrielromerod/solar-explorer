import { isolateMongo } from './testDatabase.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import express from 'express'
import { once } from 'node:events'
import { noApproval, noHabits } from '../shared/insights/nem.ts'
import { sendError } from './errors.ts'
import {
  accountPath,
  sessionAnswer,
  sessionPath,
  testPath,
} from '../shared/contracts/account.ts'

test('Email sign-in verifies a single-use link and creates a private profile without sending mail', async (t) => {
  const cleanup = isolateMongo(false)
  const origin = 'https://solar.example.com'
  Object.assign(process.env, {
    NODE_ENV: 'production',
    BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    BETTER_AUTH_URL: origin,
    RESEND_API_KEY: 'mock',
    MAIL_FROM: 'test@example.com',
    PVWATTS_API_KEY: 'mock',
  })
  const request = globalThis.fetch
  let link
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.resend.com/emails')
    const email = JSON.parse(options.body)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer mock')
    assert.equal(email.from, 'test@example.com')
    assert.deepEqual(email.to, ['reader@example.com'])
    link = new URL(
      email.text.split('\n').find((line) => line.startsWith(origin + '/')),
    )
    for (const body of [email.text, email.html]) {
      assert.match(body, /Sent by the Solar Explorer app/)
      assert.ok(body.includes(origin))
    }
    assert.ok(email.text.endsWith(origin))
    assert.doesNotMatch(
      email.text.replace(/\s+/g, ' ').slice(0, 200),
      /https?:/,
    )
    assert.ok(email.html.includes(`href="${origin}"`))
    assert.ok(email.html.includes(`>${new URL(origin).host}</a>`))
    assert.equal(email.attachments.length, 2)
    for (const image of email.attachments) {
      assert.ok(email.html.includes(`src="cid:${image.content_id}"`))
      assert.equal(image.content_type, 'image/png')
      assert.equal(
        Buffer.from(image.content, 'base64').subarray(1, 4).toString(),
        'PNG',
      )
    }
    assert.equal(email.subject, 'Sign in to Solar Explorer')
    assert.equal(link.origin, origin)
    assert.ok(
      email.html.includes('href="' + link.href.replaceAll('&', '&amp;') + '"'),
    )
    assert.match(email.html, /expires in 5 minutes/)
    assert.match(email.text, /expires in 5 minutes/)
    return Response.json({ id: 'test' })
  })
  const { accounts } = await import('./account.ts')
  const { closeDatabase } = await import('./store.ts')
  const app = express()
  accounts(app)
  app.use(sendError)
  const server = app.listen(0, '127.0.0.1')
  t.after(async () => {
    await closeDatabase()
    await cleanup()
    server.close()
  })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  for (const cookie of [
    '',
    'solar_guest=guest',
    '__Secure-better-auth.session_token=invalid',
  ]) {
    const guest = await request(url + sessionPath, { headers: { cookie } })
    assert.equal(guest.status, 200)
    assert.equal(sessionAnswer.parse(await guest.json()), null)
  }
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
  const profile = await request(url + sessionPath, {
    headers: { cookie, 'x-forwarded-for': '192.0.2.1' },
  })
  assert.equal(
    sessionAnswer.parse(await profile.json()).email,
    'reader@example.com',
  )
  const repeated = await verify()
  assert.ok(
    repeated.headers.get('location')?.includes('error') ||
      repeated.status >= 400,
  )

  // Deleting the account leaves nothing about this person in any collection.
  const { db, homes, limits } = await import('./store.ts')
  const account = sessionAnswer.parse(
    await (await request(url + sessionPath, { headers: { cookie } })).json(),
  )
  for (const owner of [account.id, 'someone-else']) {
    await homes.save(owner, crypto.randomUUID(), {
      revision: 0,
      address: '24601 Test Ave, Murrieta, CA 92562',
      answers: {
        hasPanels: 'no',
        panelEstimate: null,
        approval: noApproval,
        habits: noHabits,
      },
    })
    await limits.spend('roof', { kind: 'account', id: owner, address: '' })
    await db.collection('solar_profiles').insertOne({ _id: owner, data: {} })
    await db
      .collection('roof_reviews')
      .insertOne({ _id: { owner, address: '1' }, draft: {} })
  }
  // A second link that was never opened.
  await request(url + '/api/auth/sign-in/magic-link', post)
  const mentions = async (text) => {
    const found = []
    for (const { name } of await db.listCollections().toArray())
      for (const row of await db.collection(name).find().toArray())
        if (JSON.stringify(row).includes(text)) found.push(name)
    return [...new Set(found)].sort()
  }
  const everywhere = [
    'homes',
    'limits',
    'roof_reviews',
    'session',
    'solar_profiles',
    'user',
  ]
  assert.deepEqual(await mentions(account.id), everywhere)
  assert.deepEqual(await mentions(account.email), ['user', 'verification'])

  const remove = (headers) =>
    request(url + accountPath, { method: 'DELETE', headers })
  assert.equal((await remove({})).status, 401)
  assert.equal((await remove({ cookie })).status, 204)
  assert.deepEqual(await mentions(account.id), [])
  assert.deepEqual(await mentions(account.email), [])
  assert.deepEqual(await mentions('someone-else'), [
    'homes',
    'limits',
    'roof_reviews',
    'solar_profiles',
  ])
  assert.equal((await remove({ cookie })).status, 401)
})
