import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from './database.ts'
import { isolateMongo } from './testDatabase.mjs'

test('MongoDB persists one winning revision across connections and isolates owners', async (t) => {
  const cleanup = isolateMongo(false)
  t.after(cleanup)
  const store = await openDatabase(false)
  try {
    const owner = 'owner'
    const results = await Promise.all(
      ['A', 'B'].map((name) => store.profiles.save(owner, 0, { name })),
    )
    assert.equal(results.filter(Boolean).length, 1)
    const updates = await Promise.all(
      ['C', 'D'].map((name) => store.profiles.save(owner, 1, { name })),
    )
    assert.equal(updates.filter(Boolean).length, 1)
  } finally {
    await store.close()
  }
  const reopened = await openDatabase(false)
  try {
    const row = await reopened.profiles.read('owner')
    assert.equal(row.revision, 2)
    assert.ok(['C', 'D'].includes(row.data.name))
    assert.equal((await reopened.profiles.read('other')).revision, 0)
  } finally {
    await reopened.close()
  }
})

test('roof lookups share one atomic monthly cap and reset at midnight Pacific', async (t) => {
  t.after(isolateMongo(false))
  const client = new MongoClient(process.env.MONGODB_URI)
  const store = await openDatabase(false)
  const localStore = await openDatabase(true)
  try {
    const endOfMonth = new Date('2030-02-01T07:59:59Z')
    const nextMonth = new Date('2030-02-01T08:00:00Z')
    await client
      .db(process.env.MONGODB_DB)
      .collection('google_solar_usage')
      .insertOne({ _id: '2030-01', used: 999 })
    const finalSlots = await Promise.all([
      store.reserveRoofLookup(endOfMonth),
      localStore.reserveRoofLookup(endOfMonth),
    ])
    assert.equal(finalSlots.filter(Boolean).length, 1)
    assert.equal(await store.reserveRoofLookup(endOfMonth), false)
    assert.equal(await store.reserveRoofLookup(nextMonth), true)
  } finally {
    await client.db(process.env.MONGODB_DB + '_local').dropDatabase()
    await Promise.all([client.close(), store.close(), localStore.close()])
  }
})
