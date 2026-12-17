import { openDatabase } from './database.ts'
import { createGuests } from './guest.ts'
import { createLimits } from './limits.ts'
import { localAccounts, production, secret } from './settings.ts'

/** Everything the server keeps. There is one connection for each process. */
const database = await openDatabase(localAccounts)
export const { adapter, profiles, close: closeDatabase } = database
export const limits = await createLimits(database.db, database.shared, {
  secret,
  countAddresses: production,
})
export const guests = await createGuests(database.db, limits, secret)
