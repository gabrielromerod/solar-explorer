import { MongoClient } from 'mongodb'
import { mongodbAdapter } from '@better-auth/mongo-adapter'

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
      db,
      shared: client.db(name),
      adapter: mongodbAdapter(db, { client, transaction: false }),
      close: () => client.close(),
    }
  } catch (error) {
    await client.close()
    throw error
  }
}
