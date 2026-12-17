import { createContext, use } from 'react'
import type { Account } from '../../shared/contracts/account'

export type Session = {
  /** Undefined until the first check finishes, and null for guests. */
  account: Account | null | undefined
  failed: boolean
  setAccount: (account: Account | null) => void
  retry: () => void
}
export const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const value = use(SessionContext)
  if (!value) throw Error('useSession needs a SessionProvider')
  return value
}
