import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  type ReactNode,
} from 'react'
import { AppError, userMessage } from '../api'
import { nextStep } from '../draft/steps'
import { useDraft } from '../draft/useDraft'
import { homesKey, readHome, saveDraftHome } from './savedHomes'
import { useSession } from './useSession'

type Sync = {
  status: 'saving' | 'saved' | 'failed' | 'conflict'
  problem?: string
  /** Saves again, or opens the version another tab saved. */
  fix: () => void
}
const SyncContext = createContext<Sync | null>(null)
/** Short, so several answers given in a row are saved together. */
const pause = 400

/** Keeps the finished home in this browser saved to the signed-in account. */
export function HomeSync({ children }: { children: ReactNode }) {
  const { account, setAccount } = useSession()
  const [draft, dispatch] = useDraft()
  const client = useQueryClient()
  const accountId = account?.id
  const refresh = () =>
    client.invalidateQueries({ queryKey: homesKey(accountId) })

  const save = useMutation({
    mutationFn: saveDraftHome,
    onSuccess: (home, sent) => {
      dispatch({ type: 'saved', homeId: sent.homeId, at: sent.savedAt, home })
      void refresh()
    },
    onError: (error, sent) => {
      if (!(error instanceof AppError)) return
      if (error.code === 'signed_out') setAccount(null)
      // The home was deleted, or it belongs to another account.
      if (error.code === 'not_found' && sent.saved) {
        dispatch({ type: 'reset' })
        void refresh()
      }
    },
  })
  const reload = useMutation({
    mutationFn: readHome,
    onSuccess: (home) => {
      save.reset()
      dispatch({ type: 'open', home })
    },
  })

  const finished =
    !draft.sample && Boolean(account) && nextStep(draft) === 'summary'
  const changed = draft.saved?.at !== draft.savedAt
  const failed = save.isError && save.variables.savedAt === draft.savedAt
  const due = finished && changed && !failed && !save.isPending
  const start = useEffectEvent(() => save.mutate(draft))
  useEffect(() => {
    if (!due) return
    const timer = setTimeout(start, pause)
    return () => clearTimeout(timer)
  }, [due, draft.savedAt])

  const conflict =
    failed &&
    save.error instanceof AppError &&
    save.error.code === 'changed_elsewhere'
  const sync: Sync | null = !finished
    ? null
    : {
        status: !changed
          ? 'saved'
          : conflict
            ? 'conflict'
            : failed
              ? 'failed'
              : 'saving',
        problem: failed ? userMessage(save.error) : undefined,
        fix: () => {
          if (conflict) reload.mutate(draft.homeId)
          else save.reset()
        },
      }
  return <SyncContext value={sync}>{children}</SyncContext>
}

/** Says whether the home is saved, and what to do when it isn't. */
export function SaveStatus() {
  const sync = use(SyncContext)
  if (!sync) return null
  const { status, problem, fix } = sync
  return (
    <div className="save">
      <p role="status">
        {status === 'saved' && 'Saved to your account.'}
        {status === 'saving' && 'Saving to your account…'}
      </p>
      {problem && (
        <p role="alert">
          {problem}{' '}
          <button type="button" className="link" onClick={fix}>
            {status === 'conflict' ? 'Open the newest version' : 'Try again'}
          </button>
        </p>
      )}
    </div>
  )
}
