import { createContext, use, type Dispatch } from 'react'
import type { Draft, DraftAction } from './draft'

export const DraftContext = createContext<
  [Draft, Dispatch<DraftAction>] | null
>(null)

export function useDraft() {
  const value = use(DraftContext)
  if (!value) throw Error('useDraft needs a DraftProvider')
  return value
}
