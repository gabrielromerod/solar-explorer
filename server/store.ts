import { openDatabase } from './database.ts'
import { createGuests } from './guest.ts'
import { createHomes } from './homes.ts'
import { createLimits } from './limits.ts'
import { localAccounts, production, secret } from './settings.ts'

/** Everything the server keeps. There is one connection for each process. */
const database = await openDatabase(localAccounts)
export const { db, adapter, close: closeDatabase } = database
export const limits = await createLimits(db, database.shared, {
  secret,
  countAddresses: production,
})
export const guests = await createGuests(db, limits, secret)
export const homes = await createHomes(db)
