import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import express from 'express'
import { parseBill } from '../shared/bill/parseBill.ts'
import { textOf } from '../shared/bill/samples.mjs'
import { homesPath, savedHome } from '../shared/contracts/home.ts'
import { noApproval, noHabits } from '../shared/insights/nem.ts'
import { openDatabase } from './database.ts'
import { sendError } from './errors.ts'
import { createHomes, homesRouter } from './homes.ts'
import { moveProfiles, retireRoofPhotos } from './moveProfiles.ts'
import { isolateMongo } from './testDatabase.mjs'

const bill = parseBill(textOf('noSolar'))
const august = { ...bill, startsOn: '2026-08-01', endsOn: '2026-08-30' }
const update = {
  revision: 0,
  address: '24601 Test Ave, Murrieta, CA 92562',
  placeId: 'place-1',
  answers: {
    hasPanels: 'no',
    panelEstimate: null,
    approval: noApproval,
    habits: noHabits,
  },
}

test('Homes can be used only by the account that owns them', async (t) => {
  const cleanup = isolateMongo(false)
  const store = await openDatabase(false)
  const app = express()
  // The header stands in for a session, which account.test.mjs covers.
  app.use(
    homesRouter(await createHomes(store.db), (req, res, next) => {
      res.locals.owner = req.get('x-owner')
      next()
    }),
  )
  app.use(sendError)
  const server = app.listen(0, '127.0.0.1')
  t.after(async () => {
    server.close()
    await store.close()
    await cleanup()
  })
  await once(server, 'listening')
  const send = async (owner, method, path, body) => {
    const response = await fetch(
      'http://127.0.0.1:' + server.address().port + homesPath + path,
      {
        method,
        headers: { 'x-owner': owner, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      },
    )
    const text = await response.text()
    return { status: response.status, body: text && JSON.parse(text) }
  }
  const id = crypto.randomUUID()
  const home = '/' + id

  const temporary = { count: 17, status: 'estimated', source: 'google' }
  const withPanels = {
    ...update,
    answers: { ...update.answers, hasPanels: 'yes', panelEstimate: temporary },
  }
  assert.equal((await send('ana', 'PUT', home, withPanels)).status, 400)
  const created = await send('ana', 'PUT', home, update)
  assert.equal(created.status, 200)
  assert.equal(savedHome.parse(created.body).revision, 1)
  assert.equal(created.body.placeId, 'place-1')

  for (const [method, path, body] of [
    ['GET', home],
    ['PUT', home, update],
    ['PUT', home, { ...update, revision: 1 }],
    ['DELETE', home],
    ['PUT', home + '/bills/2026-07', bill],
    ['DELETE', home + '/bills/2026-07'],
    ['GET', '/not-an-id'],
  ])
    assert.equal((await send('bob', method, path, body)).status, 404, method)
  assert.deepEqual((await send('bob', 'GET', '')).body, [])

  // Two tabs save at once, and only the first one wins.
  const both = await Promise.all(
    ['1 First St', '2 Second St'].map((address) =>
      send('ana', 'PUT', home, { ...update, revision: 1, address }),
    ),
  )
  assert.deepEqual(both.map(({ status }) => status).sort(), [200, 409])

  // Bills stay in order, and a new reading of a month replaces the old one.
  await send('ana', 'PUT', home + '/bills/2026-08', august)
  await send('ana', 'PUT', home + '/bills/2026-07', bill)
  const again = await send('ana', 'PUT', home + '/bills/2026-07', {
    ...bill,
    amountDue: 300,
  })
  assert.deepEqual(
    again.body.bills.map((saved) => [saved.endsOn, saved.amountDue]),
    [
      ['2026-07-30', 300],
      ['2026-08-30', 331.44],
    ],
  )
  const wrongMonth = await send('ana', 'PUT', home + '/bills/2026-09', bill)
  assert.equal(wrongMonth.status, 400)
  const fewer = await send('ana', 'DELETE', home + '/bills/2026-07')
  assert.equal(fewer.body.bills.length, 1)

  // Before estimates had a source, only the confirmed count was reliable.
  const rows = store.db.collection('homes')
  const answersNow = async (old) => {
    await rows.updateOne(
      { _id: id },
      {
        $set: {
          'answers.panelCount': old.panelCount,
          'answers.panelEstimate': old.panelEstimate,
        },
      },
    )
    return (await send('ana', 'GET', home)).body.answers.panelEstimate
  }
  assert.equal(await answersNow({ panelCount: null, panelEstimate: 26 }), null)
  assert.deepEqual(await answersNow({ panelCount: 18 }), {
    count: 18,
    status: 'confirmed',
    source: 'user',
  })

  // An account keeps Google's place ID, but never its location.
  const located = { ...update, center: { latitude: 33.55, longitude: -117.21 } }
  assert.equal((await send('ana', 'PUT', home, located)).status, 400)

  assert.equal((await send('ana', 'GET', '')).body.length, 1)
  assert.equal((await send('ana', 'DELETE', home)).status, 204)
  assert.deepEqual((await send('ana', 'GET', '')).body, [])
})

test('Old profiles move once, and roof photos go after a backup', async (t) => {
  t.after(isolateMongo(false))
  const folder = await mkdtemp(join(tmpdir(), 'solar-'))
  t.after(() => rm(folder, { recursive: true }))
  const store = await openDatabase(false)
  t.after(() => store.close())
  const { db } = store
  const old = {
    provider: 'Southern California Edison',
    period: '05/01/26 – 05/31/26',
    month: '2026-05',
    due: '',
    rate: 'TOUD-4-9PM',
    address: update.address,
    zip: '92562',
    kwh: 370,
    exports: 70,
    net: 300,
    cost: 119.8,
    nemCharges: {},
  }
  const home = { address: update.address, zip: '92562', panelCount: 18 }
  await db.collection('solar_profiles').insertMany([
    {
      _id: 'ana',
      revision: 3,
      data: {
        name: '',
        households: [
          {
            home,
            report: {
              bills: [old, { ...old, provider: 'Other Power' }],
            },
          },
        ],
      },
    },
    { _id: 'bob', revision: 1, data: { name: '', home } },
    { _id: 'new', revision: 1, data: { name: '' } },
  ])
  assert.deepEqual(await moveProfiles(db), {
    moved: 2,
    alreadyMoved: 0,
    skipped: 0,
  })
  const homes = await createHomes(db)
  const [moved] = await homes.list('ana')
  assert.deepEqual(moved.answers.panelEstimate, {
    count: 18,
    status: 'confirmed',
    source: 'user',
  })
  assert.equal(moved.bills.length, 1)
  assert.equal(moved.bills[0].endsOn, '2026-05-31')
  assert.equal(moved.bills[0].imports, 370)
  assert.equal(moved.bills[0].program, 'nem2')

  // A second run keeps changes made since the first.
  await homes.save('ana', moved.id, { ...update, revision: 1 })
  assert.deepEqual(await moveProfiles(db), {
    moved: 0,
    alreadyMoved: 2,
    skipped: 0,
  })
  assert.equal((await homes.read('ana', moved.id)).answers.hasPanels, 'no')

  await db.collection('roof_reviews').insertOne({ draft: { image: 'data:x' } })
  const { file, count } = await retireRoofPhotos(db, folder)
  assert.equal(count, 1)
  assert.match(await readFile(file, 'utf8'), /data:x/)
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  assert.equal(await db.collection('roof_reviews').countDocuments(), 0)
  assert.equal(await retireRoofPhotos(db, folder), undefined)
})
