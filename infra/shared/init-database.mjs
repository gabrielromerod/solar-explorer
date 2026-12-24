// Run as root once, from the installed release. Never print credentials.
import { randomBytes } from 'node:crypto'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { MongoClient } from 'mongodb'

const base = '/etc/solar-explorer'
const socket = encodeURIComponent('/run/solar-db/mongodb-27018.sock')
const db = 'solar_explorer'
const password = () => randomBytes(32).toString('hex')
const owner = base + '/mongo-admin'
const app = base + '/database.env'
if (existsSync(app)) throw new Error('Database already provisioned')
if (!existsSync(owner))
  writeFileSync(owner, password(), { mode: 0o600, flag: 'wx' })
const secret = readFileSync(owner, 'utf8')
const connect = async (auth = '') =>
  MongoClient.connect(
    'mongodb://' + auth + socket + '/admin?directConnection=true',
    { serverSelectionTimeoutMS: 12000, maxPoolSize: 1 },
  )
const admin = 'solarOwner'
// Run inside the private network namespace for MongoDB's localhost exception.
const local = await MongoClient.connect('mongodb://127.0.0.1:27018/admin')
try {
  await local.db('admin').command({
    createUser: admin,
    pwd: secret,
    roles: [{ role: 'userAdminAnyDatabase', db: 'admin' }],
  })
} catch (error) {
  if (error.code !== 13) throw error
} finally {
  await local.close()
}
const client = await connect(admin + ':' + secret + '@')
try {
  const key = password()
  await client.db(db).command({
    createUser: 'solarApp',
    pwd: key,
    roles: [{ role: 'readWrite', db }],
  })
  const uri =
    'mongodb://solarApp:' +
    key +
    '@' +
    socket +
    '/' +
    db +
    '?directConnection=true&maxPoolSize=5'
  const check = await MongoClient.connect(uri)
  try {
    await check.db(db).listCollections().toArray()
  } finally {
    await check.close()
  }
  writeFileSync(
    app,
    'MONGODB_DB=' +
      db +
      '\nMONGODB_URI=' +
      uri +
      '\nBETTER_AUTH_SECRET=' +
      password() +
      '\n',
    { flag: 'wx', mode: 0o600 },
  )
} finally {
  await client.close()
}
