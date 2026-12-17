import { draftSchema, type Draft } from './draft.ts'

const key = 'solar-explorer-draft'
const day = 24 * 60 * 60 * 1000
const lifetime = 90 * day
/** Google lets apps keep a location for 30 days, then it's looked up again. */
const locationLifetime = 30 * day

/** Returns the saved draft, or null when it is missing, damaged or too old. */
export function loadDraft(storage: Storage, now = Date.now()): Draft | null {
  try {
    const saved = storage.getItem(key)
    if (!saved) return null
    const draft = draftSchema.safeParse(JSON.parse(saved))
    if (draft.success && now - Date.parse(draft.data.savedAt) < lifetime) {
      const { locatedAt } = draft.data
      const fresh = locatedAt && now - Date.parse(locatedAt) < locationLifetime
      return fresh
        ? draft.data
        : { ...draft.data, center: null, locatedAt: null }
    }
    storage.removeItem(key)
  } catch {
    // Private browsing can block storage, and a damaged value can't be parsed.
  }
  return null
}

/** Returns false when the browser refuses to store the draft. */
export function saveDraft(storage: Storage, draft: Draft) {
  try {
    if (draft.bill) storage.setItem(key, JSON.stringify(draft))
    else storage.removeItem(key)
    return true
  } catch {
    return false
  }
}
