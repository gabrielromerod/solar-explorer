import { isolateMongo } from '../server/testDatabase.mjs'
const cleanup = isolateMongo(true)
process.once('SIGTERM', cleanup)
await import('../server/index.ts')
