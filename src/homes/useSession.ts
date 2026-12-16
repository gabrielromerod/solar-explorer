import { createContext, use } from 'react'
import type { Profile } from '../../shared/contracts/profile'

export type Session = {
  /** Undefined until the first check finishes, and null for guests. */
  profile: Profile | null | undefined
  failed: boolean
  setProfile: (profile: Profile | null) => void
  retry: () => void
}
export const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const value = use(SessionContext)
  if (!value) throw Error('useSession needs a SessionProvider')
  return value
}
