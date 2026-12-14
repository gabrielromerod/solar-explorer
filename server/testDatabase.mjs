import { MongoClient } from 'mongodb'

// Tests never inherit the application's database or reuse a prior run.
export function isolateMongo(local) {
  delete process.env.MONGODB_URI
  const uri = process.env.TEST_MONGODB_URI
  if (!uri) return async () => {}
  const name = 'solar_test_' + crypto.randomUUID()
  process.env.MONGODB_URI = uri
  process.env.MONGODB_DB = name
  return async () => {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 })
    try {
      await client.db(local ? name + '_local' : name).dropDatabase()
    } finally {
      await client.close()
    }
  }
}
