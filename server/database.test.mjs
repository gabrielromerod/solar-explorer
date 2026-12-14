import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from './database.ts'
import { isolateMongo } from './testDatabase.mjs'

test(
  'MongoDB persists one winning revision across connections and isolates owners',
  { skip: !process.env.TEST_MONGODB_URI },
  async (t) => {
    const cleanup = isolateMongo(false)
    t.after(cleanup)
    const store = await openDatabase(false)
    try {
      assert.equal(store.kind, 'mongo')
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
  },
)
