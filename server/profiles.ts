import type { DatabaseSync } from 'node:sqlite'
import type { Preferences } from '../shared/contracts/profile.ts'
import { preferences } from '../shared/contracts/profile.ts'

export function profileStore(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS solar_profiles (
 owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL
 )`)
  const get = db.prepare(
    'SELECT revision, data FROM solar_profiles WHERE owner=?',
  )
  const insert = db.prepare(
    'INSERT OR IGNORE INTO solar_profiles (owner,revision,data) VALUES (?,1,?)',
  )
  const update = db.prepare(
    'UPDATE solar_profiles SET data=?,revision=revision+1 WHERE owner=? AND revision=?',
  )
  return {
    read(owner: string) {
      const row = get.get(owner)
      return {
        revision: Number(row?.revision ?? 0),
        data: preferences.parse(
          row ? JSON.parse(String(row.data)) : { name: '' },
        ),
      }
    },
    save(owner: string, revision: number, data: Preferences) {
      const json = JSON.stringify(preferences.parse(data))
      const result =
        revision === 0
          ? insert.run(owner, json)
          : update.run(json, owner, revision)
      return result.changes === 1
    },
  }
}
