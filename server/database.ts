import { MongoClient, MongoServerError, type Db } from 'mongodb'
import { mongodbAdapter } from '@better-auth/mongo-adapter'
import { preferences, type Preferences } from '../shared/contracts/profile.ts'

function mongoProfiles(db: Db) {
  const collection = db.collection<{
    _id: string
    revision: number
    data: Preferences
  }>('solar_profiles')
  return {
    async read(owner: string) {
      const row = await collection.findOne({ _id: owner })
      return {
        revision: row?.revision ?? 0,
        data: preferences.parse(row?.data ?? { name: '' }),
      }
    },
    async save(owner: string, revision: number, input: Preferences) {
      const data = preferences.parse(input)
      if (revision === 0) {
        try {
          await collection.insertOne({ _id: owner, revision: 1, data })
          return true
        } catch (error) {
          if (error instanceof MongoServerError && error.code === 11000)
            return false
          throw error
        }
      }
      const result = await collection.updateOne(
        { _id: owner, revision },
        { $set: { data }, $inc: { revision: 1 } },
      )
      return result.matchedCount === 1
    },
  }
}

export async function openDatabase(local: boolean) {
  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017'
  if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI)
    throw Error('Set MONGODB_URI before starting production.')
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
    ignoreUndefined: true,
  })
  try {
    await client.connect()
    const name = process.env.MONGODB_DB || 'solar_explorer'
    const db = client.db(local ? name + '_local' : name)
    await Promise.all([
      db.collection('user').createIndex({ email: 1 }, { unique: true }),
      db.collection('session').createIndex({ token: 1 }, { unique: true }),
      db.collection('session').createIndex({ userId: 1 }),
      db.collection('account').createIndex({ userId: 1 }),
      db.collection('verification').createIndex({ identifier: 1 }),
    ])
    return {
      database: mongodbAdapter(db, { client, transaction: false }),
      profiles: mongoProfiles(db),
      reserveRoofLookup: roofQuota(client.db(name)),
      close: () => client.close(),
    }
  } catch (error) {
    await client.close()
    throw error
  }
}
