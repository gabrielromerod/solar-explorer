import { isGoogleEstimate } from '../../shared/contracts/home.ts'
import { draftSchema, type Draft } from './draft.ts'

const key = 'solar-explorer-draft'
const day = 24 * 60 * 60 * 1000
const lifetime = 90 * day
/** Google lets apps keep what it found for 30 days, then we ask again. */
const googleLifetime = 30 * day

/** Returns the saved draft, or null when it is missing, damaged or too old. */
export function loadDraft(storage: Storage, now = Date.now()): Draft | null {
  try {
    const saved = storage.getItem(key)
    if (!saved) return null
    const draft = draftSchema.safeParse(JSON.parse(saved))
    if (draft.success && now - Date.parse(draft.data.savedAt) < lifetime) {
      const { locatedAt, roof } = draft.data
      const fresh = (date: string | undefined | null) =>
        date && now - Date.parse(date) < googleLifetime
      const expiredRoof = !fresh(roof?.readAt)
      const expiredCount =
        expiredRoof && isGoogleEstimate(draft.data.panelEstimate)
      const restored = {
        ...draft.data,
        ...(!fresh(locatedAt) && { center: null, locatedAt: null }),
        ...(expiredRoof && { roof: null }),
        ...(expiredCount && { panelEstimate: null }),
      }
      if (
        (locatedAt && !restored.locatedAt) ||
        (roof && expiredRoof) ||
        expiredCount
      ) {
        if (!saveDraft(storage, restored)) storage.removeItem(key)
      }
      return restored
    }
    storage.removeItem(key)
  } catch {
    // Private browsing can block storage, and a damaged value can't be parsed.
  }
  return null
}

/** Returns false when the browser refuses to store the draft. */
export function saveDraft(storage: Storage, draft: Draft | null) {
  try {
    if (draft?.bill) storage.setItem(key, JSON.stringify(draft))
    else storage.removeItem(key)
    return true
  } catch {
    return false
  }
}
