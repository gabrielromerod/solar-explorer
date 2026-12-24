// Moves data from the first version of the app. It can run more than once.
// node --env-file-if-exists=server/.env scripts/moveProfiles.mjs
import { openDatabase } from '../server/database.ts'
import { createHomes } from '../server/homes.ts'
import { moveProfiles, retireRoofPhotos } from '../server/moveProfiles.ts'
import { localAccounts } from '../server/settings.ts'

const store = await openDatabase(localAccounts)
try {
  await createHomes(store.db)
  const { moved, alreadyMoved, skipped } = await moveProfiles(store.db)
  console.log(
    `${store.db.databaseName}: ${moved} homes moved, ${alreadyMoved} already there, ${skipped} skipped.`,
  )
  const photos = await retireRoofPhotos(store.db, 'backups')
  if (photos)
    console.log(
      `${photos.count} old roof photos saved to ${photos.file} and removed from the database.`,
    )
} finally {
  await store.close()
}
