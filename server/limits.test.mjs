import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBill } from '../shared/bill/parseBill.ts'
import { textOf } from '../shared/bill/samples.mjs'
import { openDatabase } from './database.ts'
import { createGuests, guestOf, readGuest } from './guest.ts'
import { createLimits, windowAt } from './limits.ts'
import { isolateMongo } from './testDatabase.mjs'

const secret = 'test'
const codeOf = (promise) =>
  promise.then(
    () => 'ok',
    (error) => error.code,
  )
const guest = (id, address = '192.0.2.1') => ({ kind: 'guest', id, address })
const account = { kind: 'account', id: 'a1', address: '192.0.2.1' }
const noon = new Date('2026-12-16T12:00:00-08:00')
const nextDay = new Date('2026-12-17T00:00:00-08:00')

async function open(countAddresses) {
  const store = await openDatabase(false)
  const limits = await createLimits(store.db, store.shared, {
    secret,
    countAddresses,
  })
  return {
    ...store,
    limits,
    guests: await createGuests(store.db, limits, secret),
  }
}

test('Days end at midnight in California, even when clocks change', () => {
  assert.equal(windowAt(noon, 'day').name, '2026-12-16')
  assert.equal(windowAt(noon, 'day').end, nextDay.getTime())
  const clocksBack = new Date('2026-11-01T00:30:00-07:00')
  assert.equal(
    windowAt(clocksBack, 'day').end,
    Date.parse('2026-11-02T00:00:00-08:00'),
  )
  assert.equal(
    windowAt(noon, 'hour').end,
    Date.parse('2026-12-16T13:00:00-08:00'),
  )
})

test('A guest can repeat one bill but not add another, even after a restart', async (t) => {
  t.after(isolateMongo(false))
  const bill = parseBill(textOf('noSolar'))
  const other = { ...bill, startsOn: '2026-08-01', endsOn: '2026-08-30' }
  // Another photo of the same bill can miss a value or read a street oddly.
  const again = { ...bill, amountDue: undefined, address: '24601 Tost Ave' }
  let store = await open(true)
  try {
    const first = [bill, other].map((each) =>
      codeOf(store.guests.claim(guest('g1'), each, noon)),
    )
    assert.deepEqual((await Promise.all(first)).sort(), ['guest_limit', 'ok'])
    await store.guests.claim(guest('g2'), bill, noon)
  } finally {
    await store.close()
  }
  store = await open(true)
  try {
    assert.equal(await codeOf(store.guests.claim(guest('g2'), again)), 'ok')
    assert.equal(
      await codeOf(store.guests.claim(guest('g2'), other)),
      'guest_limit',
    )
    const row = await store.db.collection('guests').findOne({ _id: 'g2' })
    assert.deepEqual(Object.keys(row).sort(), ['_id', 'bill', 'expiresAt'])
    assert.match(row.bill, /^[a-f0-9]{64}$/)
    // Clearing cookies makes a new guest, but the address has its own limit.
    const codes = []
    for (let i = 3; i < 8; i++)
      codes.push(await codeOf(store.guests.claim(guest('g' + i), bill, noon)))
    assert.equal(codes.at(-1), 'too_many_requests')
    const lastSecond = new Date(noon.getTime() + 59000)
    await assert.rejects(store.guests.claim(guest('g8'), bill, lastSecond), {
      code: 'too_many_requests',
      retryAfter: 1,
    })
    await store.guests.claim(
      guest('g8'),
      bill,
      new Date(noon.getTime() + 60000),
    )
    assert.equal(
      await codeOf(store.guests.claim(guest('g9'), bill, nextDay)),
      'ok',
    )
    assert.equal(
      await codeOf(store.guests.claim(guest('g10', '192.0.2.2'), bill, noon)),
      'ok',
    )
  } finally {
    await store.close()
  }
})

test('Visitors and the whole app have their own limits', async (t) => {
  t.after(isolateMongo(false))
  const store = await open(false)
  try {
    const { limits } = store
    const tries = await Promise.all(
      Array.from({ length: 5 }, () =>
        codeOf(limits.spend('roof', guest('g1'), noon)),
      ),
    )
    assert.equal(tries.filter((code) => code === 'ok').length, 3)
    // A guest's tries don't come back the next day, but an account's do.
    assert.equal(
      await codeOf(limits.spend('roof', guest('g1'), nextDay)),
      'guest_limit',
    )
    for (let i = 0; i < 10; i++) await limits.spend('roof', account, noon)
    const refused = await limits
      .spend('roof', account, noon)
      .catch((error) => error)
    assert.equal(refused.code, 'too_many_requests')
    assert.equal(refused.retryAfter, 12 * 60 * 60)
    assert.match(refused.message, /in 12 hours/)
    await limits.spend('roof', account, nextDay)

    const day = windowAt(noon, 'day').name
    await store.shared
      .collection('limits')
      .insertOne({ _id: 'app:roof:' + day, used: 299, expiresAt: nextDay })
    const last = await Promise.all([
      codeOf(limits.reserve('roof', noon)),
      codeOf(limits.reserve('roof', noon)),
    ])
    assert.deepEqual(last.sort(), ['ok', 'service_unavailable'])

    for (const [key, used, reserve] of [
      ['address', 99, () => limits.reserve('address', noon)],
      ['email', 89, () => limits.reserveEmail(noon)],
    ]) {
      await store.shared.collection('limits').insertOne({
        _id: 'app:' + key + ':' + day,
        used,
        expiresAt: nextDay,
      })
      const attempts = await Promise.all([codeOf(reserve()), codeOf(reserve())])
      assert.deepEqual(attempts.sort(), ['ok', 'service_unavailable'])
    }
    await limits.reserveEmail(nextDay)
    await limits.forget('a1')
    assert.equal(
      await store.db.collection('limits').countDocuments({ _id: /^account/ }),
      0,
    )
  } finally {
    await store.close()
  }
})

test('The production guest cookie is signed and scoped to API requests', () => {
  let issued
  const response = {
    cookie: (...args) => {
      issued = args
    },
  }
  const visitor = guestOf({ headers: {} }, response, { secret, secure: true })
  const [name, value, options] = issued
  assert.equal(name, 'solar_guest')
  assert.equal(readGuest(name + '=' + value, secret), visitor.id)
  assert.deepEqual(options, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api',
    maxAge: 400 * 86400000,
  })
})

test('A changed guest cookie is ignored', () => {
  const id = 'a'.repeat(32)
  assert.equal(readGuest(undefined, secret), undefined)
  assert.equal(
    readGuest(`solar_guest=${id}.${'0'.repeat(64)}`, secret),
    undefined,
  )
})
