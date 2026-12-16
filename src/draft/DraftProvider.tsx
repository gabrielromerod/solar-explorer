import { useEffect, useReducer, type ReactNode } from 'react'
import { emptyDraft, reduceDraft } from './draft'
import { loadDraft, saveDraft } from './storage'
import { DraftContext } from './useDraft'

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, dispatch] = useReducer(
    reduceDraft,
    null,
    () => loadDraft(localStorage) ?? emptyDraft(),
  )
  useEffect(() => {
    saveDraft(localStorage, draft)
  }, [draft])
  return <DraftContext value={[draft, dispatch]}>{children}</DraftContext>
}
